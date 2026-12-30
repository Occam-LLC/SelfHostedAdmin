import { setTimeout as sleep } from "node:timers/promises";
import { hostname } from "node:os";
import {
  createRegistrationToken,
  deleteRegisteredRunner,
  getRunnerGroupName,
  listRegisteredRunners,
  toApiPath,
} from "../../gateways/gitHub";
import { GitHubError } from "../../gateways/gitHubApi";
import { listCommandLines } from "../../gateways/processes";
import {
  configureRunner,
  downloadRunner,
  extractRunner,
  installService,
  isServiceInstalled,
  startService,
  stopService,
  uninstallService,
} from "../../gateways/runnerPrograms";
import { readSystem } from "../../gateways/system";
import {
  adaptToNewPath,
  archiveRunner,
  createRunnerDirectory,
  deleteRunnerDirectory,
  finishTakeover,
  hideRunner,
  isShown,
  markLeaving,
  moveRunnerBack,
  moveRunnerIn,
  readTakeover,
  saveRegistration,
  saveTakeover,
  showRunner,
  undoTakeover,
  unmarkLeaving,
} from "../../repositories/managedRunners";
import { listWorkerLogs, readRunnerConfig } from "../../repositories/runnerFiles";
import { Operation, OperationPhase } from "../../schemas/operation";
import { RunnerStatus } from "../../schemas/runner";
import { detectStatus } from "../runners/detectStatus";
import { findNumber } from "../runners/groupInstances";
import { listInstances } from "../runners/listRunnerGroups";
import { forgetRegistered } from "../runners/readRegistered";
import { DiskFullError, TimeoutError } from "./describeError";

export const POLL_MS = 3000;
const CONNECT_TIMEOUT_MS = 2 * 60_000;
const STOP_TIMEOUT_MS = 60_000;
const START_TIMEOUT_MS = 30_000;
const MIN_FREE_DISK = 0.1;
// GitHub refuses longer runner names
const MAX_NAME_LENGTH = 64;

export type Context = {
  operation: Operation;
  signal: AbortSignal;
  /** Tells the user what is going on. */
  report: (phase: OperationPhase) => void;
};

/** GitHub refuses to delete a runner that has a job. */
const isBusyError = (error: unknown) => error instanceof GitHubError && error.status === 422;

export const readStatus = async (directory: string) =>
  detectStatus(directory, await listCommandLines());

/** Waits until the runner has no job. The caller can be aborted while it waits. */
export async function waitForJob(directory: string, { report, signal }: Context) {
  while ((await readStatus(directory)) === RunnerStatus.Busy) {
    report(OperationPhase.WaitingForJob);
    await sleep(POLL_MS, undefined, { signal });
  }
  signal.throwIfAborted();
}

async function waitUntilStopped(directory: string) {
  const deadline = Date.now() + STOP_TIMEOUT_MS;
  while ((await readStatus(directory)) !== RunnerStatus.Stopped) {
    if (Date.now() > deadline) throw new TimeoutError("The runner did not stop");
    await sleep(500);
  }
}

/** Starts the service and makes sure that it runs, because launchd reports no failure. */
async function startAndWait(directory: string) {
  await startService(directory);
  const deadline = Date.now() + START_TIMEOUT_MS;
  while ((await readStatus(directory)) === RunnerStatus.Stopped) {
    if (Date.now() > deadline) throw new TimeoutError("The runner did not start");
    await sleep(500);
  }
}

/** Removes a runner from this machine, without asking GitHub. */
async function deleteLocally(directory: string, isArchived = true) {
  if (isArchived) await archiveRunner(directory);
  await uninstallService(directory);
  await waitUntilStopped(directory);
  await deleteRunnerDirectory(directory);
}

/**
 * Undoes everything an installation did. Each part may be missing.
 * Returns false when the runner has a job, in which case it stays.
 */
export async function dismantleRunner(directory: string) {
  const wasShown = isShown(directory);
  await hideRunner(directory);
  const config = await readRunnerConfig(directory).catch(() => undefined);
  try {
    if (config) await deleteRegisteredRunner(config.gitHubUrl, config.agentId);
  } catch (error) {
    if (isBusyError(error) || (await readStatus(directory)) === RunnerStatus.Busy) {
      await showRunner(directory);
      return false;
    }
    // it must not take jobs unseen; the rest is done once GitHub answers again
    await uninstallService(directory);
    throw error;
  }
  // one that nobody has seen and that had no job leaves nothing to look back at
  await deleteLocally(directory, wasShown || (await listWorkerLogs(directory)).length > 0);
  return true;
}

/**
 * Installs one more instance and returns its directory, or cleans up and throws.
 * `peer` is one whose environment it gets. With `isStopped` it is not seen before it is stopped.
 */
export async function addRunner(
  context: Context,
  { peer, isStopped }: { peer: string | undefined; isStopped: boolean },
) {
  const { operation, report, signal } = context;
  const { gitHubUrl, runnerGroupId } = operation;
  report(OperationPhase.Checking);
  const { diskUsedBytes, diskTotalBytes } = await readSystem();
  if (1 - diskUsedBytes / diskTotalBytes < MIN_FREE_DISK) {
    throw new DiskFullError(`${Math.round((diskTotalBytes - diskUsedBytes) / 1e9)} GB free`);
  }

  const runnerGroup = runnerGroupId && (await getRunnerGroupName(gitHubUrl, runnerGroupId));

  report(OperationPhase.Downloading);
  const archive = await downloadRunner(gitHubUrl, signal);

  // those of one address share the numbers, as GitHub takes a name only once there
  const siblings = (await listInstances()).filter(
    (item) => item.gitHubUrl.toLowerCase() === gitHubUrl.toLowerCase(),
  );
  const target = toApiPath(gitHubUrl)?.split("/").at(-1) ?? "runner";
  const { directory, number } = await createRunnerDirectory(
    target,
    new Set(siblings.map(({ name }) => findNumber(name))),
  );
  const suffix = `-${target.slice(0, 40)}-${number}`;
  const machine = hostname().split(".")[0] ?? "";
  const name = `${machine.slice(0, MAX_NAME_LENGTH - suffix.length)}${suffix}`;
  try {
    report(OperationPhase.Registering);
    await extractRunner(archive, directory);
    signal.throwIfAborted();
    await configureRunner(directory, {
      gitHubUrl,
      token: await createRegistrationToken(gitHubUrl),
      name,
      labels: operation.customLabels ?? [],
      runnerGroup: runnerGroup || null,
      peer,
    });
    await saveRegistration(directory, {
      customLabels: operation.customLabels ?? [],
      runnerGroupId,
    });
    signal.throwIfAborted();
    report(OperationPhase.Starting);
    await startService(directory);

    report(OperationPhase.Connecting);
    const { agentId } = await readRunnerConfig(directory);
    const deadline = Date.now() + CONNECT_TIMEOUT_MS;
    let failure: Error = new TimeoutError("The runner did not connect to GitHub");
    const isOnline = async () => {
      try {
        const registered = await listRegisteredRunners(gitHubUrl);
        return registered.some((item) => item.id === agentId && item.status === "online");
      } catch (error) {
        // a short outage is no reason to throw the runner away
        if (!(error instanceof GitHubError)) throw error;
        failure = error;
        return false;
      }
    };
    while (!(await isOnline())) {
      if (Date.now() > deadline) throw failure;
      await sleep(POLL_MS, undefined, { signal });
    }
    if (isStopped) await stopRunner(context, directory);
  } catch (error) {
    // a runner that already took a job stays, because removing it would stop the job
    const isKept =
      (await readStatus(directory)) === RunnerStatus.Busy || !(await dismantleRunner(directory));
    if (!isKept) throw error;
  }
  // what was read before does not know the runner yet
  forgetRegistered();
  await showRunner(directory);
  return directory;
}

/** Removes an idle runner. Returns false when it took a job in the meantime. */
export async function removeRunner(context: Context, directory: string) {
  const { gitHubUrl, agentId } = await readRunnerConfig(directory);
  context.report(OperationPhase.Removing);
  const registered = (await listRegisteredRunners(gitHubUrl)).find((item) => item.id === agentId);
  if (registered?.busy || (await readStatus(directory)) === RunnerStatus.Busy) return false;
  await markLeaving(directory);
  try {
    await deleteRegisteredRunner(gitHubUrl, agentId);
  } catch (error) {
    // no answer does not say whether GitHub has removed it
    if (!(error instanceof GitHubError && error.status === 0)) await unmarkLeaving(directory);
    if (isBusyError(error)) return false;
    throw error;
  }
  // from here on GitHub sends no new job, but one may have arrived just before
  while ((await readStatus(directory)) === RunnerStatus.Busy) {
    context.report(OperationPhase.WaitingForJob);
    await sleep(POLL_MS);
  }
  await dismantleRunner(directory);
  return true;
}

export async function deleteRunner(context: Context, directory: string) {
  for (;;) {
    await waitForJob(directory, context);
    if (await removeRunner(context, directory)) return;
    context.report(OperationPhase.WaitingForJob);
    await sleep(POLL_MS, undefined, { signal: context.signal });
  }
}

/** Deletes a runner from this machine only, for one GitHub no longer lets us remove. */
export async function forgetRunner(context: Context, directory: string) {
  await waitForJob(directory, context);
  context.report(OperationPhase.Removing);
  await hideRunner(directory);
  await deleteLocally(directory);
}

export async function stopRunner(context: Context, directory: string) {
  if ((await readStatus(directory)) === RunnerStatus.Stopped) return;
  await waitForJob(directory, context);
  context.report(OperationPhase.Stopping);
  await stopService(directory);
  await waitUntilStopped(directory);
}

export async function startRunner(context: Context, directory: string) {
  if ((await readStatus(directory)) !== RunnerStatus.Stopped) return;
  context.report(OperationPhase.Starting);
  await startAndWait(directory);
}

/**
 * Takes over a runner that was set up by hand: same registration, new directory.
 * `origin` is where it was set up. `directory` differs from it when a restart came after the move.
 */
export async function importRunner(context: Context, origin: string, directory: string) {
  await waitForJob(directory, context);
  context.report(OperationPhase.Moving);
  const isRunning = (await readStatus(directory)) !== RunnerStatus.Stopped;
  // after a restart, what the first attempt found counts
  const { wasRunning } = (await readTakeover(directory)) ?? {
    wasRunning: isServiceInstalled(directory) && isRunning,
  };
  let current = directory;
  try {
    await saveTakeover(directory, { from: origin, wasRunning });
    if (directory === origin) {
      await uninstallService(directory);
      // one started from a terminal has no service, and has to be closed there
      await waitUntilStopped(directory);
      current = await moveRunnerIn(directory);
    }
    await adaptToNewPath(current);
    if (wasRunning) await startAndWait(current);
    else await installService(current);
    await finishTakeover(current);
    // its labels decide where it is shown, and what was read before may not have them
    forgetRegistered();
  } catch (error) {
    if (current !== origin) {
      await uninstallService(current).catch(() => {});
      await moveRunnerBack(current, origin);
    }
    await undoTakeover(origin);
    if (wasRunning) await startService(origin).catch(() => {});
    throw error;
  }
}

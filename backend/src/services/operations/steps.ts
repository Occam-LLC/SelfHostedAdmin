import { setTimeout as sleep } from "node:timers/promises";
import { basename, dirname, join } from "node:path";
import { hostname } from "node:os";
import {
  createRegistrationToken,
  deleteRegisteredRunner,
  getRunnerGroupName,
  GitHubError,
  listRegisteredRunners,
  toApiPath,
} from "../../gateways/gitHub";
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
  archiveRunner,
  createRunnerDirectory,
  deleteRunnerDirectory,
  hideRunner,
  moveRunnerBack,
  moveRunnerIn,
  showRunner,
  takeRunnerNumber,
} from "../../repositories/managedRunners";
import { readRunnerConfig } from "../../repositories/runnerFiles";
import { Operation, OperationPhase } from "../../schemas/operation";
import { RunnerStatus } from "../../schemas/runner";
import { detectStatus } from "../runners/detectStatus";
import { DiskFullError, forgetRegistered, TimeoutError } from "../runners/listRunnerGroups";

const POLL_MS = 3000;
const CONNECT_TIMEOUT_MS = 2 * 60_000;
const STOP_TIMEOUT_MS = 60_000;
const MIN_FREE_DISK = 0.1;
// GitHub refuses longer runner names
const MAX_NAME_LENGTH = 64;

export type Context = {
  operation: Operation;
  signal: AbortSignal;
  /** Tells the user what is going on. */
  report: (phase: OperationPhase, runnerName?: string) => void;
};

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

/** Undoes everything an installation did. Each part may be missing. */
export async function dismantleRunner(directory: string) {
  await hideRunner(directory);
  const config = await readRunnerConfig(directory).catch(() => undefined);
  if (config) await deleteRegisteredRunner(config.gitHubUrl, config.agentId);
  await archiveRunner(directory);
  await uninstallService(directory);
  await waitUntilStopped(directory);
  await deleteRunnerDirectory(directory);
  forgetRegistered();
}

/** Installs one more runner next to `peers`, or cleans up and throws. */
export async function addRunner(context: Context, peers: string[]) {
  const { operation, report, signal } = context;
  const { gitHubUrl } = operation;
  report(OperationPhase.Checking);
  const { diskUsedBytes, diskTotalBytes } = await readSystem();
  if (1 - diskUsedBytes / diskTotalBytes < MIN_FREE_DISK) {
    throw new DiskFullError(`${Math.round((diskTotalBytes - diskUsedBytes) / 1e9)} GB free`);
  }
  // GitHub's default group has the id 1 and needs no name
  const runnerGroup =
    operation.runnerGroupId && operation.runnerGroupId !== 1
      ? await getRunnerGroupName(gitHubUrl, operation.runnerGroupId)
      : null;

  report(OperationPhase.Downloading);
  const archive = await downloadRunner(gitHubUrl, signal);

  const number = await takeRunnerNumber();
  const target = toApiPath(gitHubUrl)?.split("/").at(-1) ?? "runner";
  const suffix = `-${target.slice(0, 40)}-${number}`;
  const machine = hostname().split(".")[0] ?? "";
  const name = `${machine.slice(0, MAX_NAME_LENGTH - suffix.length)}${suffix}`;
  const directory = await createRunnerDirectory(`${target}-${number}`);
  try {
    report(OperationPhase.Registering, name);
    await extractRunner(archive, directory);
    signal.throwIfAborted();
    await configureRunner(directory, {
      gitHubUrl,
      token: await createRegistrationToken(gitHubUrl),
      name,
      labels: operation.customLabels ?? [],
      runnerGroup,
      peer: peers[0],
    });
    signal.throwIfAborted();
    report(OperationPhase.Starting);
    await startService(directory);

    report(OperationPhase.Connecting);
    const { agentId } = await readRunnerConfig(directory);
    const deadline = Date.now() + CONNECT_TIMEOUT_MS;
    const isOnline = async () =>
      (await listRegisteredRunners(gitHubUrl)).some(
        (item) => item.id === agentId && item.status === "online",
      );
    while (!(await isOnline())) {
      if (Date.now() > deadline) throw new TimeoutError("The runner did not connect to GitHub");
      await sleep(POLL_MS, undefined, { signal });
    }
  } catch (error) {
    // a runner that already took a job stays, because removing it would stop the job
    if ((await readStatus(directory)) !== RunnerStatus.Busy) {
      await dismantleRunner(directory);
      throw error;
    }
  }
  await showRunner(directory);
  forgetRegistered();
}

/** Removes an idle runner. Returns false when it took a job in the meantime. */
export async function removeRunner(context: Context, directory: string) {
  const { gitHubUrl, agentId, agentName } = await readRunnerConfig(directory);
  context.report(OperationPhase.Removing, agentName);
  const registered = (await listRegisteredRunners(gitHubUrl)).find((item) => item.id === agentId);
  if (registered?.busy || (await readStatus(directory)) === RunnerStatus.Busy) return false;
  try {
    await deleteRegisteredRunner(gitHubUrl, agentId);
  } catch (error) {
    // GitHub refuses to delete a runner that has a job
    if (error instanceof GitHubError && error.status === 422) return false;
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
  await startService(directory);
  const deadline = Date.now() + STOP_TIMEOUT_MS;
  while ((await readStatus(directory)) === RunnerStatus.Stopped) {
    if (Date.now() > deadline) throw new TimeoutError("The runner did not start");
    await sleep(500);
  }
}

/** Takes over a runner that was set up by hand: same registration, new directory. */
export async function importRunner(context: Context, directory: string) {
  await waitForJob(directory, context);
  context.report(OperationPhase.Moving);
  const hadService = isServiceInstalled(directory);
  const wasRunning = hadService && (await readStatus(directory)) !== RunnerStatus.Stopped;
  let current = directory;
  try {
    await uninstallService(directory);
    // one started from a terminal has no service, and has to be closed there
    await waitUntilStopped(directory);
    current = await moveRunnerIn(directory);
    if (wasRunning) await startService(current);
    else await installService(current);
  } catch (error) {
    if (current !== directory) {
      await uninstallService(current).catch(() => {});
      await moveRunnerBack(current, join(dirname(directory), basename(directory)));
    }
    if (wasRunning) await startService(directory).catch(() => {});
    throw error;
  }
  forgetRegistered();
}

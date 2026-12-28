import { setTimeout as sleep } from "node:timers/promises";
import { basename } from "node:path";
import {
  deleteExpiredArchives,
  findMovedRunner,
  listManagedRunners,
  listUnlistedRunners,
  listUnmanagedRunners,
} from "../../repositories/managedRunners";
import { loadOperations, saveOperations } from "../../repositories/operations";
import { readRunnerConfig } from "../../repositories/runnerFiles";
import { Operation, OperationKind, OperationPhase } from "../../schemas/operation";
import { RunnerStatus } from "../../schemas/runner";
import {
  describeError,
  forgetRegistered,
  isSameGroup,
  listRunnerGroups,
  readRegistered,
} from "../runners/listRunnerGroups";
import {
  addRunner,
  Context,
  deleteRunner,
  dismantleRunner,
  forgetRunner,
  importRunner,
  readStatus,
  removeRunner,
  startRunner,
  stopRunner,
} from "./steps";

const POLL_MS = 3000;
const DAY_MS = 24 * 60 * 60 * 1000;

const operations = new Map<string, Operation>();
const running = new Map<string, { controller: AbortController; done: Promise<void> }>();
let cleaning: Promise<void> = Promise.resolve();
const save = () => saveOperations([...operations.values()]);

/** Another operation is working on the same runners. */
export class ConflictError extends Error {}

export const listOperations = () => [...operations.values()];

/** Returns the runners to remove first: stopped, then idle, then busy ones, the newest first. */
async function sortByRemoval(directories: string[]) {
  const order = [RunnerStatus.Stopped, RunnerStatus.Idle, RunnerStatus.Busy];
  const items = await Promise.all(
    directories.map(async (directory) => {
      const [status, { agentId }] = await Promise.all([
        readStatus(directory),
        readRunnerConfig(directory),
      ]);
      return { directory, status, agentId };
    }),
  );
  return items.sort(
    (a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.agentId - a.agentId,
  );
}

async function scaleGroup(context: Context) {
  const { operation, report, signal } = context;
  forgetRegistered();
  for (;;) {
    signal.throwIfAborted();
    // fails here when GitHub cannot be asked, before an unknown runner is taken for a missing one
    await readRegistered(operation.gitHubUrl);
    const groups = await listRunnerGroups();
    const directories =
      groups.find((group) => group.labels && isSameGroup(group, operation))?.directories ?? [];
    // read every time, because the user can change it on the way
    const target = operation.target ?? directories.length;
    if (directories.length === target) return;
    if (directories.length < target) {
      await addRunner(context, directories);
      continue;
    }
    const [next] = await sortByRemoval(directories);
    if (!next) return;
    if (next.status !== RunnerStatus.Busy && (await removeRunner(context, next.directory)))
      continue;
    report(OperationPhase.WaitingForJob);
    await sleep(POLL_MS, undefined, { signal });
  }
}

async function execute(context: Context) {
  const { operation } = context;
  if (operation.kind === OperationKind.Scale) return await scaleGroup(context);
  if (operation.kind === OperationKind.Import) {
    const origin = operation.runnerId ?? "";
    const isThere = (await listUnmanagedRunners()).includes(origin);
    const directory = isThere ? origin : await findMovedRunner(origin);
    if (directory) await importRunner(context, origin, directory);
    return;
  }
  const directory = (await listManagedRunners()).find(
    (item) => basename(item) === operation.runnerId,
  );
  // finished before a restart
  if (!directory) return;
  if (operation.kind === OperationKind.Forget) return await forgetRunner(context, directory);
  if (operation.kind === OperationKind.Delete) return await deleteRunner(context, directory);
  if (operation.kind !== OperationKind.Start) await stopRunner(context, directory);
  if (operation.kind !== OperationKind.Stop) await startRunner(context, directory);
}

function run(operation: Operation) {
  const controller = new AbortController();
  const context: Context = {
    operation,
    signal: controller.signal,
    report(phase, runnerName) {
      if (operation.phase === phase && !runnerName) return;
      operation.phase = phase;
      if (runnerName) operation.runnerName = runnerName;
      void save();
    },
  };
  const done = cleaning
    .then(() => {
      controller.signal.throwIfAborted();
      return execute(context);
    })
    .then(() => {
      operations.delete(operation.id);
    })
    .catch((error: unknown) => {
      const isCanceled = error instanceof Error && error.name === "AbortError";
      // a canceled operation can still fail to undo what it did
      if (controller.signal.aborted && isCanceled) operations.delete(operation.id);
      else operation.error = describeError(error);
    })
    .finally(async () => {
      running.delete(operation.id);
      await save();
    });
  running.set(operation.id, { controller, done });
}

type NewOperation = Pick<Operation, "kind" | "gitHubUrl"> & Partial<Operation>;

function conflicts(a: NewOperation, b: Operation) {
  const isScale = a.kind === OperationKind.Scale || b.kind === OperationKind.Scale;
  if (isScale) return a.gitHubUrl.toLowerCase() === b.gitHubUrl.toLowerCase();
  return a.runnerId === b.runnerId;
}

/** Starts an operation in the background. It goes on after a restart of SelfHostedAdmin. */
export async function startOperation(input: NewOperation): Promise<Operation> {
  for (const existing of operations.values()) {
    if (!conflicts(input, existing)) continue;
    if (existing.error) {
      operations.delete(existing.id);
      continue;
    }
    const runningOne = running.get(existing.id);
    if (runningOne?.controller.signal.aborted) {
      await runningOne.done;
      operations.delete(existing.id);
      return await startOperation(input);
    }
    const resizes = input.kind === OperationKind.Scale && existing.kind === OperationKind.Scale;
    if (!resizes || !isSameGroup({ ...existing, ...input }, existing)) {
      throw new ConflictError("These runners are being changed already");
    }
    existing.target = input.target ?? existing.target;
    await save();
    return existing;
  }
  const operation: Operation = {
    id: crypto.randomUUID(),
    runnerId: null,
    customLabels: null,
    runnerGroupId: null,
    target: null,
    runnerName: null,
    phase: OperationPhase.Checking,
    error: null,
    ...input,
  };
  operations.set(operation.id, operation);
  await save();
  run(operation);
  return operation;
}

/** Stops an operation at the next safe point, or dismisses one that failed. */
export async function cancelOperation(id: string) {
  const operation = operations.get(id);
  if (!operation) return false;
  running.get(id)?.controller.abort();
  if (operation.error) {
    operations.delete(id);
    await save();
    cleanUp();
  }
  return true;
}

/** Runs a failed operation again. What it had finished stays finished. */
export async function retryOperation(id: string) {
  const operation = operations.get(id);
  if (!operation?.error) return false;
  operation.error = null;
  cleanUp();
  run(operation);
  await save();
  return true;
}

/** Finishes the installations and removals that were cut off. Operations wait for it. */
function cleanUp() {
  // what is unlisted now may belong to one that is running
  if (running.size > 0) return;
  cleaning = cleaning.then(async () => {
    for (const directory of await listUnlistedRunners()) {
      await dismantleRunner(directory).catch((error: unknown) =>
        console.error(`could not clean up ${directory}:`, error),
      );
    }
  });
}

/** Goes on with the operations that a restart interrupted. */
export async function resumeOperations() {
  for (const operation of await loadOperations()) operations.set(operation.id, operation);
  cleanUp();
  for (const operation of operations.values()) if (!operation.error) run(operation);
  const expire = () =>
    deleteExpiredArchives().catch((error: unknown) =>
      console.error("could not delete old job records:", error),
    );
  void expire();
  setInterval(() => void expire(), DAY_MS).unref();
}

/** Waits for the operations that are running now. */
export const settleOperations = () =>
  Promise.all([cleaning, ...[...running.values()].map((item) => item.done)]);

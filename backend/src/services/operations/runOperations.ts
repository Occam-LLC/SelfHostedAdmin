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
import { describeError } from "./describeError";
import {
  addRunner,
  Context,
  deleteRunner,
  dismantleRunner,
  forgetRunner,
  importRunner,
  startRunner,
  stopRunner,
} from "./steps";

const DAY_MS = 24 * 60 * 60 * 1000;

const operations = new Map<string, Operation>();
const running = new Map<string, { controller: AbortController; done: Promise<void> }>();
let cleaning: Promise<void> = Promise.resolve();
const save = () => saveOperations([...operations.values()]);

/** Another operation is working on the same runner. */
export class ConflictError extends Error {}

export const listOperations = () => [...operations.values()];

/** Finds the runner whose environment a new one gets: one that takes the same jobs, if possible. */
async function findPeer({ gitHubUrl, peerId }: Operation) {
  const directories = await listManagedRunners();
  const peer = directories.find((directory) => basename(directory) === peerId);
  if (peer) return peer;
  for (const directory of directories) {
    const config = await readRunnerConfig(directory);
    if (config.gitHubUrl.toLowerCase() === gitHubUrl.toLowerCase()) return directory;
  }
  return undefined;
}

async function execute(context: Context) {
  const { operation } = context;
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
  if (operation.kind === OperationKind.Add) {
    if (!directory) await addRunner(context, await findPeer(operation));
    return;
  }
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

/** Starts an operation in the background. It goes on after a restart of SelfHostedAdmin. */
export async function startOperation(input: NewOperation): Promise<Operation> {
  for (const existing of operations.values()) {
    if (!input.runnerId || input.runnerId !== existing.runnerId) continue;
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
    throw new ConflictError("The runner is being changed already");
  }
  const operation: Operation = {
    id: crypto.randomUUID(),
    runnerId: null,
    customLabels: null,
    runnerGroupId: null,
    peerId: null,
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

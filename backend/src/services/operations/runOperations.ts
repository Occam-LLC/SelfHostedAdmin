import { setTimeout as sleep } from "node:timers/promises";
import {
  deleteExpiredArchives,
  findMovedRunner,
  isLeaving,
  listManagedRunners,
  listUnlistedRunners,
  listUnmanagedRunners,
} from "../../repositories/managedRunners";
import { loadOperations, saveOperations } from "../../repositories/operations";
import { Operation, OperationKind, OperationPhase } from "../../schemas/operation";
import { RunnerStatus } from "../../schemas/runner";
import { findNumber, Instance, toKey, Traits } from "../runners/groupInstances";
import { listInstances, updateRegistrations } from "../runners/listRunnerGroups";
import { describeError } from "./describeError";
import {
  addRunner,
  Context,
  deleteRunner,
  dismantleRunner,
  forgetRunner,
  importRunner,
  POLL_MS,
  readStatus,
  removeRunner,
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

/** Finds the instances of a runner. Their number can change while an operation goes on. */
const findInstances = async (traits: Traits) =>
  (await listInstances()).filter((item) => !item.isRemoved && toKey(item) === toKey(traits));

/** Finds the runner whose environment a new instance gets: one of the same runner, if possible. */
async function findPeer({ gitHubUrl }: Operation, instances: Instance[]) {
  const others = (await listInstances()).filter(
    (item) => !item.isRemoved && item.gitHubUrl.toLowerCase() === gitHubUrl.toLowerCase(),
  );
  return (instances[0] ?? others[0])?.directory;
}

const isAbort = (error: unknown) => error instanceof Error && error.name === "AbortError";

/** The step that changes the number of instances. It ends early when the number asked for changes. */
type Step = { controller: AbortController; isNeeded: (parallelism: number) => boolean };
const steps = new Map<string, Step>();

async function addInstance(context: Context, instances: Instance[]) {
  const statuses = await Promise.all(instances.map((item) => readStatus(item.directory)));
  const directory = await addRunner(context, {
    peer: await findPeer(context.operation, instances),
    // a runner the user stopped must not start to take jobs because it got bigger
    isStopped: statuses.length > 0 && statuses.every((status) => status === RunnerStatus.Stopped),
  });
  await updateRegistrations([directory]);
  // or it would go on adding without ever getting there
  if (!(await findInstances(context.operation)).some((item) => item.directory === directory)) {
    throw new Error("GitHub gave the new runner other labels than the ones asked for");
  }
}

/** Removes the instance that is missed least, or waits for one when all have a job. */
async function removeInstance(context: Context, instances: Instance[]) {
  const candidates = await Promise.all(
    instances.map(async (item) => ({ ...item, status: await readStatus(item.directory) })),
  );
  const order = [RunnerStatus.Stopped, RunnerStatus.Idle, RunnerStatus.Busy] as RunnerStatus[];
  const [first] = candidates.sort(
    (a, b) =>
      order.indexOf(a.status) - order.indexOf(b.status) ||
      (findNumber(b.name) ?? 0) - (findNumber(a.name) ?? 0),
  );
  const isRemoved =
    first && first.status !== RunnerStatus.Busy && (await removeRunner(context, first.directory));
  if (isRemoved) return;
  context.report(OperationPhase.WaitingForJob);
  await sleep(POLL_MS, undefined, { signal: context.signal });
}

/** Adds and removes instances until there are as many as asked for, which can change meanwhile. */
async function resizeRunner(context: Context) {
  const { operation, signal } = context;
  for (let isFirst = true; ; isFirst = false) {
    signal.throwIfAborted();
    const instances = await findInstances(operation);
    // GitHub does not know this one any more, so it cannot be kept
    const leaving = instances.find(({ directory }) => isLeaving(directory));
    if (leaving) {
      await deleteRunner(context, leaving.directory);
      continue;
    }
    const target = operation.parallelism ?? instances.length;
    const count = instances.length;
    if (count === target) return;
    // the user adds a runner to get more, never to lose what is there
    if (operation.kind === OperationKind.Add && count > target) return;
    if (operation.kind === OperationKind.Resize && isFirst && count === 0) {
      throw new Error("The labels of the runner have changed, or it is gone");
    }
    const isGrowing = count < target;
    const controller = new AbortController();
    steps.set(operation.id, {
      controller,
      isNeeded: (parallelism) => (isGrowing ? parallelism > count : parallelism < count),
    });
    const step = { ...context, signal: AbortSignal.any([signal, controller.signal]) };
    try {
      await (isGrowing ? addInstance(step, instances) : removeInstance(step, instances));
    } catch (error) {
      if (signal.aborted || !controller.signal.aborted || !isAbort(error)) throw error;
    } finally {
      steps.delete(operation.id);
    }
  }
}

async function takeOver(context: Context, origin: string) {
  const isThere = (await listUnmanagedRunners()).includes(origin);
  const directory = isThere ? origin : await findMovedRunner(origin);
  if (directory) await importRunner(context, origin, directory);
}

async function changeInstance(context: Context, directory: string) {
  const { kind } = context.operation;
  if (kind === OperationKind.Forget) return await forgetRunner(context, directory);
  if (kind === OperationKind.Delete) return await deleteRunner(context, directory);
  if (kind !== OperationKind.Start) await stopRunner(context, directory);
  if (kind !== OperationKind.Stop) await startRunner(context, directory);
}

async function execute(context: Context) {
  const { operation } = context;
  const { kind, origin } = operation;
  if (kind === OperationKind.Import) return await takeOver(context, origin ?? "");
  if (kind === OperationKind.Add || kind === OperationKind.Resize) {
    return await resizeRunner(context);
  }
  // each one waits for its own job only
  const results = await Promise.allSettled(
    (await listManagedRunners())
      .filter((directory) => operation.directories?.includes(directory))
      .map((directory) => changeInstance(context, directory)),
  );
  const failures = results.flatMap((item) => (item.status === "rejected" ? [item.reason] : []));
  // a failure tells more than the cancellation of the others
  if (failures.length > 0) throw failures.find((error) => !isAbort(error)) ?? failures[0];
}

function run(operation: Operation) {
  const controller = new AbortController();
  const context: Context = {
    operation,
    signal: controller.signal,
    report(phase) {
      if (operation.phase === phase) return;
      operation.phase = phase;
      void save();
    },
  };
  const work = async () => {
    await cleaning;
    let parallelism: number | null;
    do {
      parallelism = operation.parallelism;
      controller.signal.throwIfAborted();
      await execute(context);
    } while (parallelism !== operation.parallelism);
    operations.delete(operation.id);
  };
  const done = work()
    .catch((error: unknown) => {
      // a canceled operation can still fail to undo what it did
      if (controller.signal.aborted && isAbort(error)) operations.delete(operation.id);
      else operation.error = describeError(error);
    })
    .finally(async () => {
      running.delete(operation.id);
      await save();
    });
  running.set(operation.id, { controller, done });
}

type NewOperation = Traits & Pick<Operation, "kind"> & Partial<Operation>;

/** Whether two operations are about the same runner. */
function haveSameSubject(a: NewOperation, b: NewOperation) {
  if (a.origin || b.origin) return a.origin === b.origin;
  return (
    toKey(a) === toKey(b) || Boolean(a.directories?.some((item) => b.directories?.includes(item)))
  );
}

/** A runner that is taken over joins one of its address, whose instances must not be counted then. */
const isMixedUp = (a: NewOperation, b: NewOperation) =>
  Boolean(a.origin) !== Boolean(b.origin) &&
  a.gitHubUrl.toLowerCase() === b.gitHubUrl.toLowerCase();

/**
 * Starts an operation in the background. It goes on after a restart of SelfHostedAdmin.
 * A runner whose parallelism is being changed goes on to the new one.
 */
export async function startOperation(input: NewOperation): Promise<Operation> {
  for (const existing of operations.values()) {
    if (!existing.error && isMixedUp(existing, input)) {
      throw new ConflictError("Runners of this address are being changed already");
    }
    if (!haveSameSubject(existing, input)) continue;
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
    if (input.kind === OperationKind.Resize && existing.parallelism !== null) {
      existing.kind = OperationKind.Resize;
      existing.parallelism = input.parallelism ?? existing.parallelism;
      const step = steps.get(existing.id);
      if (step && !step.isNeeded(existing.parallelism)) step.controller.abort();
      await save();
      return existing;
    }
    throw new ConflictError("The runner is being changed already");
  }
  const { kind, gitHubUrl, customLabels, runnerGroupId } = input;
  const operation: Operation = {
    id: crypto.randomUUID(),
    kind,
    gitHubUrl,
    customLabels,
    runnerGroupId,
    parallelism: input.parallelism ?? null,
    directories: input.directories ?? null,
    origin: input.origin ?? null,
    phase: OperationPhase.Checking,
    error: null,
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
  for (const other of operations.values()) {
    if (!other.error && isMixedUp(other, operation)) return false;
  }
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

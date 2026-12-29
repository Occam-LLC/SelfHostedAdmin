import { listUnmanagedRunners } from "../../repositories/managedRunners";
import { readRunnerConfig } from "../../repositories/runnerFiles";
import { Operation, OperationKind, OperationResponse } from "../../schemas/operation";
import { nameNew, RunnerGroup, toKey } from "../runners/groupInstances";
import { listRunnerGroups } from "../runners/listRunnerGroups";
import { listOperations } from "./runOperations";

async function readOriginName(origin: string, runners: RunnerGroup[]) {
  if ((await listUnmanagedRunners()).includes(origin)) {
    return (await readRunnerConfig(origin)).agentName;
  }
  // it has been moved already
  const moved = runners
    .flatMap(({ instances }) => instances)
    .find(({ directory }) => directory.split("/").at(-1) === origin.split("/").at(-1));
  return moved?.name ?? origin;
}

async function describe(operation: Operation, runners: RunnerGroup[]): Promise<OperationResponse> {
  const { id, kind, gitHubUrl, parallelism, phase, error, origin } = operation;
  const known = { id, kind, gitHubUrl, parallelism, phase, error };
  if (kind === OperationKind.Import) {
    return { ...known, runnerId: null, runnerName: await readOriginName(origin ?? "", runners) };
  }
  const { directories } = operation;
  const runner =
    runners.find(({ instances }) =>
      instances.some(({ directory }) => directories?.includes(directory)),
    ) ?? runners.find((item) => toKey(item) === toKey(operation));
  const isThere = runner && runner.instances.length > 0;
  return {
    ...known,
    runnerId: isThere ? runner.id : null,
    runnerName: runner?.name ?? nameNew(operation, runners),
  };
}

/** Returns the operations with the runners they belong to. */
export async function describeOperations(operations = listOperations()) {
  const runners = await listRunnerGroups();
  return await Promise.all(operations.map((operation) => describe(operation, runners)));
}

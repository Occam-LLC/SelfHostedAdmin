import { basename } from "node:path";
import { RegisteredRunner } from "../../gateways/gitHub";
import { GitHubError } from "../../gateways/gitHubApi";
import { listManagedRunners } from "../../repositories/managedRunners";
import { readRunnerConfig } from "../../repositories/runnerFiles";
import { Operation, OperationKind } from "../../schemas/operation";
import { readRegistered } from "./readRegistered";

// the id of the group that every organization has
const DEFAULT_GROUP = 1;

type Traits = Pick<Operation, "gitHubUrl" | "customLabels" | "runnerGroupId">;

/** Two runners with the same key take the same jobs. */
const toKey = ({ gitHubUrl, customLabels, runnerGroupId }: Traits) =>
  JSON.stringify([
    gitHubUrl.toLowerCase(),
    (customLabels ?? []).map((label) => label.toLowerCase()).sort(),
    runnerGroupId,
  ]);

function readTraits(gitHubUrl: string, { labels, runner_group_id }: RegisteredRunner) {
  const custom = labels.filter((label) => label.type === "custom");
  return {
    gitHubUrl,
    customLabels: custom.map((label) => label.name),
    runnerGroupId: runner_group_id === DEFAULT_GROUP ? null : (runner_group_id ?? null),
  };
}

/** Finds the runners that take the same jobs as the one in `directory`, and those being added. */
export async function findRunnerGroup(directory: string, operations: Operation[]) {
  const { gitHubUrl, agentId } = await readRunnerConfig(directory);
  const registered = await readRegistered(gitHubUrl);
  const own = registered.find((item) => item.id === agentId);
  if (!own) throw new GitHubError(404, "GitHub does not know this runner");
  const traits = readTraits(gitHubUrl, own);
  const runnerIds: string[] = [];
  for (const item of await listManagedRunners()) {
    const config = await readRunnerConfig(item);
    if (config.gitHubUrl.toLowerCase() !== gitHubUrl.toLowerCase()) continue;
    const other = registered.find((runner) => runner.id === config.agentId);
    if (other && toKey(readTraits(gitHubUrl, other)) === toKey(traits)) {
      runnerIds.push(basename(item));
    }
  }
  const additions = operations.filter(
    (operation) =>
      operation.kind === OperationKind.Add &&
      toKey(operation) === toKey(traits) &&
      // installed, and about to be done
      !runnerIds.includes(operation.runnerId ?? ""),
  );
  const isLeaving = (id: string) =>
    operations.some(
      ({ kind, runnerId, error }) => kind === OperationKind.Delete && runnerId === id && !error,
    );
  return {
    traits,
    parallelism:
      runnerIds.filter((id) => !isLeaving(id)).length +
      additions.filter(({ error }) => !error).length,
    labels: own.labels.map((label) => label.name),
    runnerIds,
    additionIds: additions.map(({ id }) => id),
  };
}

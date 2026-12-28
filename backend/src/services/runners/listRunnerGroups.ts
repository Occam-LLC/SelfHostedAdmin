import {
  GitHubError,
  listRegisteredRunners,
  NotConnectedError,
  RegisteredRunner,
} from "../../gateways/gitHub";
import { listManagedRunners } from "../../repositories/managedRunners";
import { readRunnerConfig } from "../../repositories/runnerFiles";
import { OperationError, OperationErrorCode } from "../../schemas/operation";
import { CommandError } from "../../lib/runCommand";

const CACHE_MS = 60_000;
const cache = new Map<string, { at: number; runners: Promise<RegisteredRunner[]> }>();

/** Returns the runners registered to an address, asking GitHub at most once a minute. */
export function readRegistered(gitHubUrl: string) {
  const cached = cache.get(gitHubUrl);
  if (cached && cached.at > Date.now() - CACHE_MS) return cached.runners;
  const runners = listRegisteredRunners(gitHubUrl);
  cache.set(gitHubUrl, { at: Date.now(), runners });
  return runners;
}

export const forgetRegistered = () => cache.clear();

export class DiskFullError extends Error {}
export class TimeoutError extends Error {}

/** Names the reason of a failure, so that the UI can explain it in the user's language. */
export function describeError(error: unknown): OperationError {
  const detail = error instanceof Error ? error.message : String(error);
  const code = () => {
    if (error instanceof NotConnectedError) return OperationErrorCode.NotConnected;
    if (error instanceof DiskFullError) return OperationErrorCode.DiskFull;
    if (error instanceof TimeoutError) return OperationErrorCode.Timeout;
    if (error instanceof GitHubError) {
      if (error.status === 401 || error.status === 403) return OperationErrorCode.Forbidden;
      if (error.status === 404) return OperationErrorCode.NotFound;
      if (error.status === 0) return OperationErrorCode.Unreachable;
    }
    return OperationErrorCode.Failed;
  };
  if (!(error instanceof CommandError || error instanceof GitHubError)) console.error(error);
  return { code: code(), detail };
}

/** Runners that take the same jobs. */
export type RunnerGroup = {
  gitHubUrl: string;
  /** Null when GitHub does not know the runners or could not be asked. */
  labels: string[] | null;
  customLabels: string[];
  runnerGroupId: number | null;
  directories: string[];
  error: OperationError | null;
};

const normalize = (labels: string[]) =>
  labels
    .map((label) => label.toLowerCase())
    .sort()
    .join(",");

/** Whether two groups take the same jobs. */
export function isSameGroup(
  a: { gitHubUrl: string; customLabels: string[] | null; runnerGroupId: number | null },
  b: { gitHubUrl: string; customLabels: string[] | null; runnerGroupId: number | null },
) {
  return (
    a.gitHubUrl.toLowerCase() === b.gitHubUrl.toLowerCase() &&
    normalize(a.customLabels ?? []) === normalize(b.customLabels ?? []) &&
    // GitHub's default group has the id 1
    (a.runnerGroupId ?? 1) === (b.runnerGroupId ?? 1)
  );
}

/** Sorts the managed runners into groups that take the same jobs. */
export async function listRunnerGroups() {
  const groups: RunnerGroup[] = [];
  for (const directory of await listManagedRunners()) {
    const { gitHubUrl, agentId } = await readRunnerConfig(directory);
    let registered: RegisteredRunner | undefined;
    let error: OperationError | null = null;
    try {
      registered = (await readRegistered(gitHubUrl)).find((item) => item.id === agentId);
    } catch (caught) {
      error = describeError(caught);
    }
    const group: RunnerGroup = {
      gitHubUrl,
      labels: registered?.labels.map((label) => label.name) ?? null,
      customLabels:
        registered?.labels.filter((label) => label.type === "custom").map((label) => label.name) ??
        [],
      runnerGroupId: registered?.runner_group_id ?? null,
      directories: [directory],
      error,
    };
    const same = groups.find(
      (item) => (item.labels === null) === (group.labels === null) && isSameGroup(item, group),
    );
    if (same) same.directories.push(directory);
    else groups.push(group);
  }
  return groups;
}

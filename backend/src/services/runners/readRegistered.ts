import { listRegisteredRunners, RegisteredRunner } from "../../gateways/gitHub";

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

// the id of the group that every organization has
const DEFAULT_GROUP = 1;

/** Returns what the user chose: the labels GitHub does not add by itself, and the runner group. */
export const traitsOf = ({ labels, runner_group_id }: RegisteredRunner) => ({
  customLabels: labels.filter((label) => label.type === "custom").map((label) => label.name),
  runnerGroupId: runner_group_id === DEFAULT_GROUP ? null : (runner_group_id ?? null),
});

export const forgetRegistered = () => cache.clear();

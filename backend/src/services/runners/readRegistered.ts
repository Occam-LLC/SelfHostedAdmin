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

/** Returns the labels the user chose, without the ones GitHub adds by itself. */
export const customLabelsOf = ({ labels }: RegisteredRunner) =>
  labels.filter((label) => label.type === "custom").map((label) => label.name);

export const forgetRegistered = () => cache.clear();

import { setTimeout as sleep } from "node:timers/promises";
import { GitHubError, NotConnectedError } from "../../gateways/gitHubApi";
import {
  listManagedRunners,
  listRemovedRunners,
  readRegistration,
  saveRegistration,
} from "../../repositories/managedRunners";
import { readRunnerConfig } from "../../repositories/runnerFiles";
import { groupInstances, Instance, toKey } from "./groupInstances";
import { readRegistered, traitsOf } from "./readRegistered";

// a slow GitHub must not keep the screens waiting
const FIRST_ANSWER_MS = 5000;

async function updateRegistration(directory: string) {
  const { gitHubUrl, agentId } = await readRunnerConfig(directory);
  const own = (await readRegistered(gitHubUrl)).find((item) => item.id === agentId);
  if (!own) return;
  const registration = traitsOf(own);
  const known = await readRegistration(directory);
  if (JSON.stringify(registration) !== JSON.stringify(known)) {
    await saveRegistration(directory, registration);
  }
}

/** Saves the labels GitHub has for the runners. The known ones stay when it does not answer. */
export async function updateRegistrations(directories: string[]) {
  await Promise.all(
    directories.map((directory) =>
      updateRegistration(directory).catch((error: unknown) => {
        // the screens that change runners say what is wrong with the connection
        if (error instanceof GitHubError || error instanceof NotConnectedError) return;
        console.error(`could not update the labels of ${directory}: ${String(error)}`);
      }),
    ),
  );
}

async function readInstance(directory: string, isRemoved: boolean): Promise<Instance> {
  const { agentName, gitHubUrl } = await readRunnerConfig(directory);
  const { customLabels, runnerGroupId } = (await readRegistration(directory)) ?? {
    customLabels: null,
    runnerGroupId: null,
  };
  return { directory, name: agentName, gitHubUrl, customLabels, runnerGroupId, isRemoved };
}

/**
 * Runners removed before their labels were kept belong to the only runner of their address, if
 * there is just one. That is saved, so that their jobs stay there when another runner is added.
 */
async function adoptArchives(live: Instance[], archived: Instance[]) {
  return await Promise.all(
    archived.map(async (item) => {
      if (item.customLabels) return item;
      const near = live.filter(
        ({ gitHubUrl }) => gitHubUrl.toLowerCase() === item.gitHubUrl.toLowerCase(),
      );
      const [first] = near;
      if (!first?.customLabels || new Set(near.map(toKey)).size > 1) return item;
      const { customLabels, runnerGroupId } = first;
      await saveRegistration(item.directory, { customLabels, runnerGroupId });
      return { ...item, customLabels, runnerGroupId };
    }),
  );
}

/** Returns every registered runner of this machine, and those removed in the last 30 days. */
export async function listInstances() {
  const [directories, archives] = await Promise.all([listManagedRunners(), listRemovedRunners()]);
  // waited for once, because runners cannot be told apart before
  const known = await Promise.all(directories.map(readRegistration));
  const unknown = directories.filter((_, index) => !known[index]);
  if (unknown.length > 0)
    await Promise.race([updateRegistrations(unknown), sleep(FIRST_ANSWER_MS)]);
  // changes made on GitHub show up in the next list
  void updateRegistrations(directories);
  const live = await Promise.all(directories.map((directory) => readInstance(directory, false)));
  const archived = await Promise.all(archives.map((archive) => readInstance(archive, true)));
  return [...live, ...(await adoptArchives(live, archived))];
}

/** Returns the runners the way the screens show them. */
export const listRunnerGroups = async () => groupInstances(await listInstances());

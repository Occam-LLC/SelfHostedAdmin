import { GitHubError, NotConnectedError } from "../../gateways/gitHubApi";
import { readCustomLabels, saveCustomLabels } from "../../repositories/managedRunners";
import { readRunnerConfig } from "../../repositories/runnerFiles";
import { customLabelsOf, readRegistered } from "./readRegistered";

async function updateLabelsOf(directory: string) {
  const { gitHubUrl, agentId } = await readRunnerConfig(directory);
  const own = (await readRegistered(gitHubUrl)).find((item) => item.id === agentId);
  if (!own) return;
  const labels = customLabelsOf(own);
  const known = await readCustomLabels(directory);
  if (JSON.stringify(labels) !== JSON.stringify(known)) await saveCustomLabels(directory, labels);
}

/** Saves the labels GitHub has for the runners. The known ones stay when it does not answer. */
export async function updateLabels(directories: string[]) {
  await Promise.all(
    directories.map((directory) =>
      updateLabelsOf(directory).catch((error: unknown) => {
        // the screens that change runners say what is wrong with the connection
        if (error instanceof GitHubError || error instanceof NotConnectedError) return;
        console.error(`could not update the labels of ${directory}: ${String(error)}`);
      }),
    ),
  );
}

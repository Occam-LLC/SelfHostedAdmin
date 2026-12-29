import { join } from "node:path";
import { z } from "zod";
import { env } from "../lib/env";
import { readJson, writeJson } from "../lib/jsonFile";

const file = () => join(env.DATA_DIR, "github-apps.json");
const GitHubAppSchema = z.object({
  id: z.number().int(),
  slug: z.string(),
  owner: z.string(),
  isOrganization: z.boolean(),
  privateKey: z.string(),
});
export type GitHubApp = z.infer<typeof GitHubAppSchema>;

/** Returns the GitHub Apps that were created from this dashboard, at most one for each owner. */
export const readGitHubApps = async () => (await readJson(file(), z.array(GitHubAppSchema))) ?? [];

/** Saves an app. It takes the place of an earlier one of the same owner. */
export async function saveGitHubApp(app: GitHubApp) {
  const others = (await readGitHubApps()).filter((item) => item.owner !== app.owner);
  await writeJson(file(), [...others, app]);
}

export async function removeGitHubApp(id: number) {
  await writeJson(
    file(),
    (await readGitHubApps()).filter((item) => item.id !== id),
  );
}

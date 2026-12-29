import { z } from "zod";
import { readGitHubApps } from "../repositories/gitHubApps";
import { readGitHubConnection } from "../repositories/gitHubToken";
import { callApi, GitHubError, NotConnectedError, readPages } from "./gitHubApi";
import { createInstallationToken, findInstallation, listAppAddresses } from "./gitHubApp";

/** Turns the address a runner is registered to into its API path, or undefined when it has none. */
export function toApiPath(gitHubUrl: string) {
  const [, owner, repository, rest] = new URL(gitHubUrl).pathname.split("/");
  if (!owner || rest || owner === "enterprises") return undefined;
  return repository ? `/repos/${owner}/${repository}` : `/orgs/${owner}`;
}

function requireApiPath(gitHubUrl: string) {
  const path = toApiPath(gitHubUrl);
  if (!path) throw new GitHubError(404, `${gitHubUrl} is not a repository or an organization`);
  return path;
}

const installationTokens = new Map<string, { token: string; expiresAt: number }>();

/** Returns a token of the GitHub App that covers the address, or undefined when no app does. */
async function findAppToken(gitHubUrl: string, path: string) {
  const known = installationTokens.get(gitHubUrl);
  if (known && known.expiresAt > Date.now() + 5 * 60_000) return known.token;
  const owner = path.split("/")[2]?.toLowerCase();
  const app = (await readGitHubApps()).find((item) => item.owner.toLowerCase() === owner);
  if (!app) return undefined;
  const created = await createInstallationToken(app, (await findInstallation(app, path)).id);
  installationTokens.set(gitHubUrl, created);
  return created.token;
}

/** Prefers the GitHub App. The saved token stands in where the app has no access. */
async function findToken(gitHubUrl: string, path: string) {
  try {
    const token = await findAppToken(gitHubUrl, path);
    if (token) return token;
  } catch (error) {
    const isRefused = error instanceof GitHubError && [401, 403, 404].includes(error.status);
    const saved = isRefused ? await readGitHubConnection() : undefined;
    if (!saved) throw error;
    return saved.token;
  }
  const saved = await readGitHubConnection();
  if (!saved) throw new NotConnectedError("GitHub is not connected");
  return saved.token;
}

/** Calls the API below the repository or organization a runner is registered to. */
async function call(gitHubUrl: string, path: string, method?: string) {
  const base = requireApiPath(gitHubUrl);
  const token = await findToken(gitHubUrl, base);
  try {
    return await callApi(`${base}${path}`, { method, token });
  } catch (error) {
    // the app may have lost its access, or may have been connected anew
    installationTokens.delete(gitHubUrl);
    throw error;
  }
}

/** Forgets the tokens that were created for GitHub Apps, after one was connected or removed. */
export const forgetInstallationTokens = () => installationTokens.clear();

export const isGitHubConnected = async () =>
  Boolean(await readGitHubConnection()) || (await readGitHubApps()).length > 0;

/** Returns the login the token belongs to. */
export async function getLogin(token: string) {
  return z.object({ login: z.string() }).parse(await callApi("/user", { token })).login;
}

/** Returns the addresses of the organizations the token's user owns, as far as the token may know. */
async function listOwnedOrganizations(token: string) {
  try {
    const memberships = await readPages(
      "/user/memberships/orgs?state=active",
      (path) => callApi(path, { token }),
      (body) =>
        z
          .array(z.object({ role: z.string(), organization: z.object({ login: z.string() }) }))
          .parse(body),
    );
    return memberships
      .filter((item) => item.role === "admin")
      .map((item) => `https://github.com/${item.organization.login}`);
  } catch (error) {
    // many tokens may not read this, and the repositories are worth showing without it
    if (error instanceof GitHubError) return [];
    throw error;
  }
}

async function listTokenAddresses(token: string) {
  const [organizations, repositories] = await Promise.all([
    listOwnedOrganizations(token),
    readPages(
      "/user/repos?sort=pushed",
      (path) => callApi(path, { token }),
      (body) =>
        z
          .array(
            z.object({
              html_url: z.url(),
              permissions: z.object({ admin: z.boolean() }).optional(),
            }),
          )
          .parse(body),
    ),
  ]);
  return [
    ...organizations,
    ...repositories.filter((item) => item.permissions?.admin).map((item) => item.html_url),
  ];
}

/** Returns the addresses of the repositories and organizations that runners can be added to. */
export async function listAddresses() {
  const saved = await readGitHubConnection();
  const lists = await Promise.allSettled([
    ...(await readGitHubApps()).map(listAppAddresses),
    ...(saved ? [listTokenAddresses(saved.token)] : []),
  ]);
  const found = lists.flatMap((list) => (list.status === "fulfilled" ? [list.value] : []));
  const failed = lists.find((list) => list.status === "rejected");
  // one connection that does not work must not hide what the others can reach
  if (failed && found.length === 0) throw failed.reason;
  return [...new Set(found.flat())];
}

const RegisteredRunnerSchema = z.object({
  id: z.number().int(),
  status: z.string(),
  busy: z.boolean(),
  runner_group_id: z.number().int().optional(),
  labels: z.array(z.object({ name: z.string(), type: z.string().optional() })),
});
export type RegisteredRunner = z.infer<typeof RegisteredRunnerSchema>;

export function listRegisteredRunners(gitHubUrl: string) {
  return readPages(
    "/actions/runners",
    (path) => call(gitHubUrl, path),
    (body) => z.object({ runners: z.array(RegisteredRunnerSchema) }).parse(body).runners,
  );
}

/** Issues the token that lets one runner register itself. It expires after an hour. */
export async function createRegistrationToken(gitHubUrl: string) {
  const body = await call(gitHubUrl, "/actions/runners/registration-token", "POST");
  return z.object({ token: z.string() }).parse(body).token;
}

/** Removes a runner from GitHub. A runner that is already gone counts as removed. */
export async function deleteRegisteredRunner(gitHubUrl: string, agentId: number) {
  await call(gitHubUrl, `/actions/runners/${agentId}`, "DELETE").catch((error: unknown) => {
    if (!(error instanceof GitHubError) || error.status !== 404) throw error;
  });
}

export async function getRunnerGroupName(gitHubUrl: string, runnerGroupId: number) {
  const body = await call(gitHubUrl, `/actions/runner-groups/${runnerGroupId}`);
  return z.object({ name: z.string() }).parse(body).name;
}

/** Finds the runner package GitHub currently offers for a machine. */
export async function findRunnerPackage(gitHubUrl: string, os: string, architecture: string) {
  const packages = z
    .array(
      z.object({
        os: z.string(),
        architecture: z.string(),
        download_url: z.url(),
        filename: z.string().regex(/^[\w.-]+$/),
        sha256_checksum: z.string().optional(),
      }),
    )
    .parse(await call(gitHubUrl, "/actions/runners/downloads"));
  const found = packages.find((item) => item.os === os && item.architecture === architecture);
  if (!found) throw new GitHubError(404, `GitHub offers no runner for ${os} ${architecture}`);
  return found;
}

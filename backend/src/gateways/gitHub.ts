import { z } from "zod";
import { env } from "../lib/env";
import { readGitHubConnection } from "../repositories/gitHubToken";

/** GitHub answered with an error, or did not answer (status 0). */
export class GitHubError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** No token has been saved yet. */
export class NotConnectedError extends Error {}

async function call(path: string, options: { method?: string; token?: string } = {}) {
  const token = options.token ?? (await readGitHubConnection())?.token;
  if (!token) throw new NotConnectedError("GitHub is not connected");
  const response = await fetch(`${env.GITHUB_API_URL}${path}`, {
    method: options.method ?? "GET",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "SelfHostedAdmin",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    signal: AbortSignal.timeout(20_000),
  }).catch((error: unknown) => {
    throw new GitHubError(0, String(error));
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { message?: string } | null;
    throw new GitHubError(response.status, body?.message ?? response.statusText);
  }
  return response.status === 204 ? undefined : await response.json();
}

async function callAll<T>(path: string, read: (body: unknown) => T[]) {
  const all: T[] = [];
  for (let page = 1; ; page++) {
    const items = read(
      await call(`${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`),
    );
    all.push(...items);
    if (items.length < 100) return all;
  }
}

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

/** Returns the login the token belongs to. */
export async function getLogin(token: string) {
  return z.object({ login: z.string() }).parse(await call("/user", { token })).login;
}

/** Returns the addresses of the repositories the token can administer. */
export async function listAdministeredRepositories() {
  const repositories = await callAll("/user/repos?sort=pushed", (body) =>
    z
      .array(
        z.object({
          html_url: z.url(),
          permissions: z.object({ admin: z.boolean() }).optional(),
        }),
      )
      .parse(body),
  );
  return repositories.filter((item) => item.permissions?.admin).map((item) => item.html_url);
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
  return callAll(
    `${requireApiPath(gitHubUrl)}/actions/runners`,
    (body) => z.object({ runners: z.array(RegisteredRunnerSchema) }).parse(body).runners,
  );
}

/** Issues the token that lets one runner register itself. It expires after an hour. */
export async function createRegistrationToken(gitHubUrl: string) {
  const path = `${requireApiPath(gitHubUrl)}/actions/runners/registration-token`;
  return z.object({ token: z.string() }).parse(await call(path, { method: "POST" })).token;
}

/** Removes a runner from GitHub. A runner that is already gone counts as removed. */
export async function deleteRegisteredRunner(gitHubUrl: string, agentId: number) {
  await call(`${requireApiPath(gitHubUrl)}/actions/runners/${agentId}`, { method: "DELETE" }).catch(
    (error: unknown) => {
      if (!(error instanceof GitHubError) || error.status !== 404) throw error;
    },
  );
}

export async function getRunnerGroupName(gitHubUrl: string, runnerGroupId: number) {
  const path = `${requireApiPath(gitHubUrl)}/actions/runner-groups/${runnerGroupId}`;
  return z.object({ name: z.string() }).parse(await call(path)).name;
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
    .parse(await call(`${requireApiPath(gitHubUrl)}/actions/runners/downloads`));
  const found = packages.find((item) => item.os === os && item.architecture === architecture);
  if (!found) throw new GitHubError(404, `GitHub offers no runner for ${os} ${architecture}`);
  return found;
}

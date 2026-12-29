import { env } from "../lib/env";

/** GitHub answered with an error, or did not answer (status 0). */
export class GitHubError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Nothing has been connected that could be used for the account. */
export class NotConnectedError extends Error {}

/** Calls GitHub's API. `token` is left out for what GitHub tells everyone. */
export async function callApi(
  path: string,
  { method = "GET", token }: { method?: string; token?: string } = {},
) {
  const response = await fetch(`${env.GITHUB_API_URL}${path}`, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      ...(token && { Authorization: `Bearer ${token}` }),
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

/** Reads every page of a list. */
export async function readPages<T>(
  path: string,
  call: (path: string) => Promise<unknown>,
  read: (body: unknown) => T[],
) {
  const all: T[] = [];
  for (let page = 1; ; page++) {
    const items = read(
      await call(`${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`),
    );
    all.push(...items);
    if (items.length < 100) return all;
  }
}

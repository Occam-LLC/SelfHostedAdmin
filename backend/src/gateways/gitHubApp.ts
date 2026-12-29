import { createPrivateKey, sign } from "node:crypto";
import { z } from "zod";
import { GitHubApp } from "../repositories/gitHubApps";
import { callApi, GitHubError, readPages } from "./gitHubApi";

const HOMEPAGE = "https://github.com/Occam-LLC/SelfHostedAdmin";

/** The page where the user chooses the repositories of an app that is not installed yet. */
export const getInstallUrl = ({ slug }: GitHubApp) =>
  `https://github.com/apps/${slug}/installations/new`;

export const getSettingsUrl = ({ slug, owner, isOrganization }: GitHubApp) =>
  `https://github.com/${isOrganization ? `organizations/${owner}/` : ""}settings/apps/${slug}`;

/** Describes a new GitHub App, and the page that creates it once the user agrees. */
export async function describeNewApp(owner: string, origin: string, state: string) {
  const { login, type } = z
    .object({ login: z.string(), type: z.string() })
    .parse(await callApi(`/users/${owner}`));
  const isOrganization = type === "Organization";
  const manifest = {
    // names are unique across GitHub
    name: `SelfHostedAdmin-${crypto.randomUUID().slice(0, 6)}`,
    url: HOMEPAGE,
    // nothing is sent there, but GitHub wants an address it can reach
    hook_attributes: { url: HOMEPAGE, active: false },
    redirect_url: `${origin}/api/github/apps/created`,
    setup_url: `${origin}/settings`,
    setup_on_update: true,
    // only the owner can install it
    public: false,
    default_permissions: {
      administration: "write",
      ...(isOrganization && { organization_self_hosted_runners: "write" }),
    },
  };
  const page = isOrganization ? `organizations/${login}/settings/apps/new` : "settings/apps/new";
  return {
    action: `https://github.com/${page}?state=${state}`,
    manifest: JSON.stringify(manifest),
  };
}

/** Fetches the app GitHub has just created, with its private key. The code works once. */
export async function fetchNewApp(code: string): Promise<GitHubApp> {
  const path = `/app-manifests/${encodeURIComponent(code)}/conversions`;
  const app = z
    .object({
      id: z.number().int(),
      slug: z.string(),
      pem: z.string(),
      owner: z.object({ login: z.string(), type: z.string() }),
    })
    .parse(await callApi(path, { method: "POST" }));
  return {
    id: app.id,
    slug: app.slug,
    owner: app.owner.login,
    isOrganization: app.owner.type === "Organization",
    privateKey: app.pem,
  };
}

/** Signs the short-lived proof that a request comes from the app itself. */
function createAppToken({ id, privateKey }: GitHubApp) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  // GitHub accepts at most 10 minutes. The start in the past allows for a clock that is ahead
  const claims = { iat: now - 60, exp: now + 8 * 60, iss: String(id) };
  const content = `${encode({ alg: "RS256", typ: "JWT" })}.${encode(claims)}`;
  const signature = sign("sha256", Buffer.from(content), createPrivateKey(privateKey));
  return `${content}.${signature.toString("base64url")}`;
}

const InstallationSchema = z.object({
  id: z.number().int(),
  html_url: z.url(),
  suspended_at: z.string().nullish(),
});

/** Returns where the app is installed, or undefined before the user has chosen repositories. */
export async function readInstallation(app: GitHubApp) {
  const body = await callApi("/app/installations", { token: createAppToken(app) });
  // the app is private, so its owner is the only one who can have it installed
  const [installation] = z.array(InstallationSchema).parse(body);
  if (installation?.suspended_at) throw new GitHubError(403, "The GitHub App is suspended");
  return installation;
}

/** Finds the installation for an API path such as `/repos/owner/name`. It fails when none covers it. */
export async function findInstallation(app: GitHubApp, path: string) {
  return InstallationSchema.parse(
    await callApi(`${path}/installation`, { token: createAppToken(app) }),
  );
}

/** Creates a token for the API. It expires after an hour. */
export async function createInstallationToken(app: GitHubApp, installationId: number) {
  const path = `/app/installations/${installationId}/access_tokens`;
  const { token, expires_at } = z
    .object({ token: z.string(), expires_at: z.iso.datetime() })
    .parse(await callApi(path, { method: "POST", token: createAppToken(app) }));
  return { token, expiresAt: Date.parse(expires_at) };
}

/** Returns the addresses the app reaches: the chosen repositories, and the organization if it is one. */
export async function listAppAddresses(app: GitHubApp) {
  const installation = await readInstallation(app);
  if (!installation) return [];
  const { token } = await createInstallationToken(app, installation.id);
  const repositories = await readPages(
    "/installation/repositories",
    (path) => callApi(path, { token }),
    (body) =>
      z.object({ repositories: z.array(z.object({ html_url: z.url() })) }).parse(body).repositories,
  );
  return [
    ...(app.isOrganization ? [`https://github.com/${app.owner}`] : []),
    ...repositories.map((item) => item.html_url),
  ];
}

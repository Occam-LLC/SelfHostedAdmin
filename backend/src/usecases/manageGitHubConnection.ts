import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { createRegistrationToken, getLogin, listAddresses } from "../gateways/gitHub";
import { getInstallUrl, getSettingsUrl, readInstallation } from "../gateways/gitHubApp";
import { jsonBody, jsonResponse, problem } from "../lib/problem";
import { GitHubApp, readGitHubApps } from "../repositories/gitHubApps";
import {
  readGitHubConnection,
  removeGitHubConnection,
  saveGitHubConnection,
} from "../repositories/gitHubToken";
import { listManagedRunners, listUnmanagedRunners } from "../repositories/managedRunners";
import { readRunnerConfig } from "../repositories/runnerFiles";
import {
  GitHubConnectRequestSchema,
  GitHubStatusSchema,
  AddressListSchema,
} from "../schemas/settings";
import { describeError } from "../services/operations/describeError";
import { forgetRegistered } from "../services/runners/readRegistered";

async function readAppStatus(app: GitHubApp) {
  const { id, owner } = app;
  const shown = {
    id,
    owner,
    repositoriesUrl: getInstallUrl(app),
    settingsUrl: getSettingsUrl(app),
  };
  try {
    const installation = await readInstallation(app);
    if (!installation) return { ...shown, isInstalled: false, error: null };
    return { ...shown, repositoriesUrl: installation.html_url, isInstalled: true, error: null };
  } catch (error) {
    return { ...shown, isInstalled: false, error: describeError(error) };
  }
}

async function readStatus() {
  const directories = [...(await listManagedRunners()), ...(await listUnmanagedRunners())];
  const configs = await Promise.all(directories.map(readRunnerConfig));
  const targets = await Promise.all(
    [...new Set(configs.map((config) => config.gitHubUrl))].map(async (gitHubUrl) => {
      try {
        // the only way to find out whether the token may add runners; an unused one just expires
        await createRegistrationToken(gitHubUrl);
        return { gitHubUrl, error: null };
      } catch (error) {
        return { gitHubUrl, error: describeError(error) };
      }
    }),
  );
  const apps = await Promise.all((await readGitHubApps()).map(readAppStatus));
  return { apps, login: (await readGitHubConnection())?.login ?? null, targets };
}

export const getGitHubStatusRoute = createRoute({
  method: "get",
  path: "/",
  operationId: "getGitHubStatus",
  tags: ["Settings"],
  summary: "Get how GitHub is connected and what may be changed there",
  responses: { 200: jsonResponse("Connection", GitHubStatusSchema) },
});

export const getGitHubStatusHandler: RouteHandler<typeof getGitHubStatusRoute> = async (c) =>
  c.json(await readStatus(), 200);

export const connectGitHubRoute = createRoute({
  method: "put",
  path: "/",
  operationId: "connectGitHub",
  tags: ["Settings"],
  summary: "Save the token used to add and remove runners",
  request: { body: jsonBody(GitHubConnectRequestSchema) },
  responses: {
    200: jsonResponse("Connected", GitHubStatusSchema),
    400: problem("GitHub did not accept the token"),
  },
});

export const connectGitHubHandler: RouteHandler<typeof connectGitHubRoute> = async (c) => {
  const { token } = c.req.valid("json");
  try {
    await saveGitHubConnection({ token, login: await getLogin(token) });
    forgetRegistered();
  } catch (error) {
    return c.json({ error: describeError(error) }, 400);
  }
  return c.json(await readStatus(), 200);
};

export const disconnectGitHubRoute = createRoute({
  method: "delete",
  path: "/",
  operationId: "disconnectGitHub",
  tags: ["Settings"],
  summary: "Forget the token",
  responses: { 204: { description: "Forgotten" } },
});

export const disconnectGitHubHandler: RouteHandler<typeof disconnectGitHubRoute> = async (c) => {
  await removeGitHubConnection();
  forgetRegistered();
  return c.body(null, 204);
};

export const listAddressesRoute = createRoute({
  method: "get",
  path: "/addresses",
  operationId: "listAddresses",
  tags: ["Settings"],
  summary: "List the repositories and organizations that runners can be added to",
  responses: {
    200: jsonResponse("Addresses", AddressListSchema),
    400: problem("GitHub could not be asked"),
  },
});

export const listAddressesHandler: RouteHandler<typeof listAddressesRoute> = async (c) => {
  try {
    return c.json({ addresses: await listAddresses() }, 200);
  } catch (error) {
    return c.json({ error: describeError(error) }, 400);
  }
};

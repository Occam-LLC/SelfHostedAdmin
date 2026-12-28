import { createRoute, RouteHandler } from "@hono/zod-openapi";
import {
  createRegistrationToken,
  getLogin,
  listAdministeredRepositories,
} from "../gateways/gitHub";
import { jsonBody, jsonResponse, problem } from "../lib/problem";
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
  RepositoryListSchema,
} from "../schemas/settings";
import { describeError, forgetRegistered } from "../services/runners/listRunnerGroups";

async function readStatus() {
  const connection = await readGitHubConnection();
  if (!connection) return { login: null, targets: [] };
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
  return { login: connection.login, targets };
}

export const getGitHubStatusRoute = createRoute({
  method: "get",
  path: "/",
  operationId: "getGitHubStatus",
  tags: ["Settings"],
  summary: "Get which GitHub account is connected and what it may change",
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
  } catch (error) {
    return c.json({ error: describeError(error) }, 400);
  }
  forgetRegistered();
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

export const listRepositoriesRoute = createRoute({
  method: "get",
  path: "/repositories",
  operationId: "listRepositories",
  tags: ["Settings"],
  summary: "List the repositories the token can add runners to",
  responses: {
    200: jsonResponse("Addresses", RepositoryListSchema),
    400: problem("GitHub could not be asked"),
  },
});

export const listRepositoriesHandler: RouteHandler<typeof listRepositoriesRoute> = async (c) => {
  try {
    return c.json({ repositories: await listAdministeredRepositories() }, 200);
  } catch (error) {
    return c.json({ error: describeError(error) }, 400);
  }
};

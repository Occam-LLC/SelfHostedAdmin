import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { forgetInstallationTokens } from "../gateways/gitHub";
import { describeNewApp, fetchNewApp, getInstallUrl } from "../gateways/gitHubApp";
import { jsonBody, jsonResponse, problem } from "../lib/problem";
import { removeGitHubApp, saveGitHubApp } from "../repositories/gitHubApps";
import {
  CreateGitHubAppRequestSchema,
  GitHubAppCreatedQuerySchema,
  GitHubAppFormSchema,
  GitHubAppIdParamSchema,
} from "../schemas/settings";
import { describeError, TimeoutError } from "../services/operations/describeError";
import { forgetRegistered } from "../services/runners/readRegistered";

const STATE_LIFETIME_MS = 60 * 60_000;
/** When each app creation that was started here ends. Another website cannot know the keys. */
const states = new Map<string, number>();

function takeState(state: string | undefined) {
  const expiresAt = states.get(state ?? "") ?? 0;
  states.delete(state ?? "");
  return expiresAt > Date.now();
}

export const createGitHubAppRoute = createRoute({
  method: "post",
  path: "/apps",
  operationId: "createGitHubApp",
  tags: ["Settings"],
  summary: "Get the form that creates a GitHub App for an account",
  request: { body: jsonBody(CreateGitHubAppRequestSchema) },
  responses: {
    200: jsonResponse("What the browser sends to GitHub", GitHubAppFormSchema),
    400: problem("GitHub does not know the account"),
  },
});

export const createGitHubAppHandler: RouteHandler<typeof createGitHubAppRoute> = async (c) => {
  const { owner, origin } = c.req.valid("json");
  const state = crypto.randomUUID();
  try {
    const form = await describeNewApp(owner, origin, state);
    for (const [key, expiresAt] of states) if (expiresAt < Date.now()) states.delete(key);
    states.set(state, Date.now() + STATE_LIFETIME_MS);
    return c.json(form, 200);
  } catch (error) {
    return c.json({ error: describeError(error) }, 400);
  }
};

export const finishGitHubAppRoute = createRoute({
  method: "get",
  path: "/apps/created",
  operationId: "finishGitHubApp",
  tags: ["Settings"],
  summary: "Save the app GitHub has created, and go on to the choice of repositories",
  request: { query: GitHubAppCreatedQuerySchema },
  responses: { 302: { description: "To GitHub, or back to the settings with the reason" } },
});

export const finishGitHubAppHandler: RouteHandler<typeof finishGitHubAppRoute> = async (c) => {
  const { code, state } = c.req.valid("query");
  try {
    if (!takeState(state) || !code) throw new TimeoutError("This app creation has expired");
    const app = await fetchNewApp(code);
    await saveGitHubApp(app);
    forgetInstallationTokens();
    forgetRegistered();
    return c.redirect(getInstallUrl(app));
  } catch (error) {
    return c.redirect(`/settings?gitHubAppError=${describeError(error).code}`);
  }
};

export const removeGitHubAppRoute = createRoute({
  method: "delete",
  path: "/apps/{appId}",
  operationId: "removeGitHubApp",
  tags: ["Settings"],
  summary: "Forget the private key of a GitHub App",
  request: { params: GitHubAppIdParamSchema },
  responses: { 204: { description: "Forgotten" } },
});

export const removeGitHubAppHandler: RouteHandler<typeof removeGitHubAppRoute> = async (c) => {
  await removeGitHubApp(Number(c.req.valid("param").appId));
  forgetInstallationTokens();
  forgetRegistered();
  return c.body(null, 204);
};

import { createRoute, RouteHandler } from "@hono/zod-openapi";
import {
  fetchNewCommits,
  installUpdate,
  isRestartable,
  readCurrentCommit,
} from "../gateways/appRelease";
import { jsonResponse, problem } from "../lib/problem";
import { AppStatusSchema, NewCommitsSchema } from "../schemas/settings";
import { OperationErrorCode } from "../schemas/operation";
import { describeError } from "../services/operations/describeError";

// the files on disk can be newer than the code that runs
const current = readCurrentCommit();
current.catch(() => {});
const startedAt = new Date().toISOString();
let isUpdating = false;
let updateError: string | null = null;

/** Ends the process after the response has left. launchd starts it again. */
const restart = () => setTimeout(() => process.exit(0), 500);

export const getAppStatusRoute = createRoute({
  method: "get",
  path: "/",
  operationId: "getAppStatus",
  tags: ["Settings"],
  summary: "Get the version of SelfHostedAdmin that is running",
  responses: { 200: jsonResponse("Version", AppStatusSchema) },
});

export const getAppStatusHandler: RouteHandler<typeof getAppStatusRoute> = async (c) =>
  c.json(
    { current: await current, startedAt, isRestartable: isRestartable(), isUpdating, updateError },
    200,
  );

export const listNewCommitsRoute = createRoute({
  method: "get",
  path: "/updates",
  operationId: "listNewCommits",
  tags: ["Settings"],
  summary: "List the changes that are not installed yet",
  responses: {
    200: jsonResponse("Changes, newest first", NewCommitsSchema),
    400: problem("The repository could not be reached"),
  },
});

export const listNewCommitsHandler: RouteHandler<typeof listNewCommitsRoute> = async (c) => {
  try {
    return c.json({ commits: await fetchNewCommits() }, 200);
  } catch (error) {
    return c.json({ error: describeError(error) }, 400);
  }
};

const notRestartable = {
  error: { code: OperationErrorCode.Failed, detail: "Nothing would start the service again" },
};
const accepted = { description: "Started. The service restarts" };

export const updateAppRoute = createRoute({
  method: "post",
  path: "/update",
  operationId: "updateApp",
  tags: ["Settings"],
  summary: "Install the newest version and restart",
  responses: { 202: accepted, 409: problem("The service cannot restart by itself") },
});

export const updateAppHandler: RouteHandler<typeof updateAppRoute> = async (c) => {
  if (!isRestartable()) return c.json(notRestartable, 409);
  if (!isUpdating) {
    isUpdating = true;
    updateError = null;
    void installUpdate()
      .then(restart)
      .catch((error: unknown) => {
        updateError = describeError(error).detail;
        isUpdating = false;
      });
  }
  return c.body(null, 202);
};

export const restartAppRoute = createRoute({
  method: "post",
  path: "/restart",
  operationId: "restartApp",
  tags: ["Settings"],
  summary: "Restart SelfHostedAdmin. Runners and their jobs go on",
  responses: { 202: accepted, 409: problem("The service cannot restart by itself") },
});

export const restartAppHandler: RouteHandler<typeof restartAppRoute> = async (c) => {
  if (!isRestartable() || isUpdating) return c.json(notRestartable, 409);
  restart();
  return c.body(null, 202);
};

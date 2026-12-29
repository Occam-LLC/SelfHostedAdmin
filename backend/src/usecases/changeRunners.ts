import { basename } from "node:path";
import { createRoute, RouteHandler, z } from "@hono/zod-openapi";
import { isGitHubConnected } from "../gateways/gitHub";
import { jsonBody, jsonResponse, problem } from "../lib/problem";
import { listManagedRunners, listUnmanagedRunners } from "../repositories/managedRunners";
import { readRunnerConfig } from "../repositories/runnerFiles";
import {
  OperationErrorCode,
  OperationIdParamSchema,
  OperationKind,
  OperationSchema,
} from "../schemas/operation";
import { RunnerIdParamSchema } from "../schemas/runner";
import {
  AddRunnersRequestSchema,
  RunnerActionRequestSchema,
  RunnerGroupSchema,
} from "../schemas/runnerManagement";
import { describeError } from "../services/operations/describeError";
import {
  cancelOperation,
  ConflictError,
  listOperations,
  retryOperation,
  startOperation,
} from "../services/operations/runOperations";
import { findRunnerGroup } from "../services/runners/findRunnerGroup";

const accepted = jsonResponse("The change goes on in the background", OperationSchema);
const allAccepted = jsonResponse("The changes go on in the background", z.array(OperationSchema));
const done = { description: "Done" };
const failure = (code: OperationErrorCode, detail: string) => ({ error: { code, detail } });
const notFound = failure(OperationErrorCode.NotFound, "Not found");

export const addRunnersRoute = createRoute({
  method: "post",
  path: "/",
  operationId: "addRunners",
  tags: ["Runner management"],
  summary: "Install runners on this machine",
  request: { body: jsonBody(AddRunnersRequestSchema) },
  responses: { 202: allAccepted, 400: problem("No connection to GitHub") },
});

export const addRunnersHandler: RouteHandler<typeof addRunnersRoute> = async (c) => {
  if (!(await isGitHubConnected())) {
    return c.json(failure(OperationErrorCode.NotConnected, "GitHub is not connected"), 400);
  }
  const { count, ...input } = c.req.valid("json");
  const operations = [];
  for (let index = 0; index < count; index++) {
    operations.push(await startOperation({ kind: OperationKind.Add, ...input }));
  }
  return c.json(operations, 202);
};

const findDirectory = async (runnerId: string) =>
  (await listManagedRunners()).find((item) => basename(item) === runnerId);

export const getRunnerGroupRoute = createRoute({
  method: "get",
  path: "/{runnerId}/group",
  operationId: "getRunnerGroup",
  tags: ["Runner management"],
  summary: "Get the runners that take the same jobs as this one",
  request: { params: RunnerIdParamSchema },
  responses: {
    200: jsonResponse("Group", RunnerGroupSchema),
    400: problem("GitHub could not be asked, or does not know the runner"),
    404: problem("No such runner"),
  },
});

export const getRunnerGroupHandler: RouteHandler<typeof getRunnerGroupRoute> = async (c) => {
  const directory = await findDirectory(c.req.valid("param").runnerId);
  if (!directory) return c.json(notFound, 404);
  try {
    const { traits: _, ...group } = await findRunnerGroup(directory, listOperations());
    return c.json(group, 200);
  } catch (error) {
    return c.json({ error: describeError(error) }, 400);
  }
};

export const addToRunnerGroupRoute = createRoute({
  method: "post",
  path: "/{runnerId}/group",
  operationId: "addToRunnerGroup",
  tags: ["Runner management"],
  summary: "Install one more runner that takes the same jobs as this one",
  request: { params: RunnerIdParamSchema },
  responses: {
    202: accepted,
    400: problem("GitHub could not be asked, or does not know the runner"),
    404: problem("No such runner"),
  },
});

export const addToRunnerGroupHandler: RouteHandler<typeof addToRunnerGroupRoute> = async (c) => {
  const { runnerId } = c.req.valid("param");
  const directory = await findDirectory(runnerId);
  if (!directory) return c.json(notFound, 404);
  try {
    const { traits } = await findRunnerGroup(directory, []);
    const input = { kind: OperationKind.Add, ...traits, peerId: runnerId };
    return c.json(await startOperation(input), 202);
  } catch (error) {
    return c.json({ error: describeError(error) }, 400);
  }
};

export const changeRunnerRoute = createRoute({
  method: "post",
  path: "/{runnerId}/operations",
  operationId: "changeRunner",
  tags: ["Runner management"],
  summary:
    "Delete, start, stop or restart a runner once it has no job. FORGET deletes without asking GitHub",
  request: { params: RunnerIdParamSchema, body: jsonBody(RunnerActionRequestSchema) },
  responses: {
    202: accepted,
    404: problem("No such runner"),
    409: problem("The runner is being changed already"),
  },
});

export const changeRunnerHandler: RouteHandler<typeof changeRunnerRoute> = async (c) => {
  const { runnerId } = c.req.valid("param");
  const directory = await findDirectory(runnerId);
  if (!directory) return c.json(notFound, 404);
  const { gitHubUrl, agentName } = await readRunnerConfig(directory);
  try {
    const { kind } = c.req.valid("json");
    return c.json(await startOperation({ kind, gitHubUrl, runnerId, runnerName: agentName }), 202);
  } catch (error) {
    if (!(error instanceof ConflictError)) throw error;
    return c.json(failure(OperationErrorCode.Failed, error.message), 409);
  }
};

export const importRunnersRoute = createRoute({
  method: "post",
  path: "/import",
  operationId: "importRunners",
  tags: ["Runner management"],
  summary: "Take over the runners that were set up by hand",
  responses: {
    202: allAccepted,
    409: problem("The runners are being changed already"),
  },
});

export const importRunnersHandler: RouteHandler<typeof importRunnersRoute> = async (c) => {
  const operations = [];
  try {
    for (const directory of await listUnmanagedRunners()) {
      const { gitHubUrl, agentName } = await readRunnerConfig(directory);
      operations.push(
        await startOperation({
          kind: OperationKind.Import,
          gitHubUrl,
          runnerId: directory,
          runnerName: agentName,
        }),
      );
    }
  } catch (error) {
    if (!(error instanceof ConflictError)) throw error;
    return c.json(failure(OperationErrorCode.Failed, error.message), 409);
  }
  return c.json(operations, 202);
};

export const retryOperationRoute = createRoute({
  method: "post",
  path: "/{operationId}/retry",
  operationId: "retryOperation",
  tags: ["Runner management"],
  summary: "Go on with a change that failed",
  request: { params: OperationIdParamSchema },
  responses: { 204: done, 404: problem("No such failed change") },
});

export const retryOperationHandler: RouteHandler<typeof retryOperationRoute> = async (c) =>
  (await retryOperation(c.req.valid("param").operationId))
    ? c.body(null, 204)
    : c.json(notFound, 404);

export const cancelOperationRoute = createRoute({
  method: "delete",
  path: "/{operationId}",
  operationId: "cancelOperation",
  tags: ["Runner management"],
  summary: "Stop a change at the next safe point, or dismiss a failed one",
  request: { params: OperationIdParamSchema },
  responses: { 204: done, 404: problem("No such change") },
});

export const cancelOperationHandler: RouteHandler<typeof cancelOperationRoute> = async (c) =>
  (await cancelOperation(c.req.valid("param").operationId))
    ? c.body(null, 204)
    : c.json(notFound, 404);

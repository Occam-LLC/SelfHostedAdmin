import { cpus } from "node:os";
import { basename } from "node:path";
import { createRoute, RouteHandler, z } from "@hono/zod-openapi";
import { jsonBody, jsonResponse, problem } from "../lib/problem";
import { readGitHubConnection } from "../repositories/gitHubToken";
import { listManagedRunners, listUnmanagedRunners } from "../repositories/managedRunners";
import { readRunnerConfig } from "../repositories/runnerFiles";
import {
  OperationErrorCode,
  OperationIdParamSchema,
  OperationKind,
  OperationSchema,
} from "../schemas/operation";
import { RunnerIdParamSchema } from "../schemas/runner";
import { RunnerActionRequestSchema, ScaleRequestSchema } from "../schemas/runnerGroup";
import {
  cancelOperation,
  ConflictError,
  retryOperation,
  startOperation,
} from "../services/operations/runOperations";

const accepted = jsonResponse("The change goes on in the background", OperationSchema);
const done = { description: "Done" };
const failure = (code: OperationErrorCode, detail: string) => ({ error: { code, detail } });
const notFound = failure(OperationErrorCode.NotFound, "Not found");

export const scaleRunnersRoute = createRoute({
  method: "put",
  path: "/",
  operationId: "scaleRunners",
  tags: ["Runner management"],
  summary: "Set how many jobs a group runs in parallel, adding or removing runners",
  request: { body: jsonBody(ScaleRequestSchema) },
  responses: {
    202: accepted,
    400: problem("More runners than the machine has cores, or no connection to GitHub"),
    409: problem("The runners are being changed already"),
  },
});

export const scaleRunnersHandler: RouteHandler<typeof scaleRunnersRoute> = async (c) => {
  const { parallelism, ...group } = c.req.valid("json");
  if (parallelism > cpus().length) {
    return c.json(failure(OperationErrorCode.Failed, `At most ${cpus().length}`), 400);
  }
  if (!(await readGitHubConnection())) {
    return c.json(failure(OperationErrorCode.NotConnected, "GitHub is not connected"), 400);
  }
  try {
    const operation = await startOperation({
      kind: OperationKind.Scale,
      ...group,
      target: parallelism,
    });
    return c.json(operation, 202);
  } catch (error) {
    if (!(error instanceof ConflictError)) throw error;
    return c.json(failure(OperationErrorCode.Failed, error.message), 409);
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
  const directory = (await listManagedRunners()).find((item) => basename(item) === runnerId);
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
    202: jsonResponse("The changes go on in the background", z.array(OperationSchema)),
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

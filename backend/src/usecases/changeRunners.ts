import { createRoute, RouteHandler, z } from "@hono/zod-openapi";
import { isGitHubConnected } from "../gateways/gitHub";
import { jsonBody, jsonResponse, problem } from "../lib/problem";
import { listUnmanagedRunners } from "../repositories/managedRunners";
import { readRunnerConfig } from "../repositories/runnerFiles";
import {
  OperationErrorCode,
  OperationIdParamSchema,
  OperationKind,
  OperationSchema,
} from "../schemas/operation";
import { RunnerIdParamSchema } from "../schemas/runner";
import {
  AddRunnerRequestSchema,
  ParallelismRequestSchema,
  RunnerActionRequestSchema,
} from "../schemas/runnerManagement";
import { describeOperations } from "../services/operations/describeOperations";
import {
  cancelOperation,
  ConflictError,
  retryOperation,
  startOperation,
} from "../services/operations/runOperations";
import { toKey } from "../services/runners/groupInstances";
import { listRunnerGroups } from "../services/runners/listRunnerGroups";

const accepted = jsonResponse("The change goes on in the background", OperationSchema);
const allAccepted = jsonResponse("The changes go on in the background", z.array(OperationSchema));
const done = { description: "Done" };
const failure = (code: OperationErrorCode, detail: string) => ({ error: { code, detail } });
const notFound = failure(OperationErrorCode.NotFound, "Not found");
const inConflict = (error: unknown) => {
  if (!(error instanceof ConflictError)) throw error;
  return failure(OperationErrorCode.Failed, error.message);
};

async function start(...input: Parameters<typeof startOperation>) {
  const [operation] = await describeOperations([await startOperation(...input)]);
  return operation!;
}

const findRunner = async (runnerId: string) =>
  (await listRunnerGroups()).find(({ id, instances }) => id === runnerId && instances.length > 0);

export const addRunnerRoute = createRoute({
  method: "post",
  path: "/",
  operationId: "addRunner",
  tags: ["Runner management"],
  summary: "Install a runner on this machine",
  request: { body: jsonBody(AddRunnerRequestSchema) },
  responses: {
    202: accepted,
    400: problem("GitHub is not connected, or has not told the labels of the runners there"),
    409: problem("There is a runner with this address and these labels already"),
  },
});

export const addRunnerHandler: RouteHandler<typeof addRunnerRoute> = async (c) => {
  if (!(await isGitHubConnected())) {
    return c.json(failure(OperationErrorCode.NotConnected, "GitHub is not connected"), 400);
  }
  const { parallelism, ...input } = c.req.valid("json");
  const traits = { ...input, runnerGroupId: null };
  const live = (await listRunnerGroups()).filter(({ instances }) => instances.length > 0);
  const isUnknown = live.some(
    ({ gitHubUrl, customLabels }) =>
      !customLabels && gitHubUrl.toLowerCase() === traits.gitHubUrl.toLowerCase(),
  );
  // it could be the same runner
  if (isUnknown) {
    const detail = "The labels of the runners of this address are not known";
    return c.json(failure(OperationErrorCode.NotFound, detail), 400);
  }
  const existing = live.find((runner) => toKey(runner) === toKey(traits));
  if (existing) {
    return c.json(failure(OperationErrorCode.Failed, `${existing.name} is there already`), 409);
  }
  try {
    return c.json(await start({ kind: OperationKind.Add, ...traits, parallelism }), 202);
  } catch (error) {
    return c.json(inConflict(error), 409);
  }
};

export const setParallelismRoute = createRoute({
  method: "put",
  path: "/{runnerId}/parallelism",
  operationId: "setParallelism",
  tags: ["Runner management"],
  summary: "Set how many jobs a runner takes at a time",
  request: { params: RunnerIdParamSchema, body: jsonBody(ParallelismRequestSchema) },
  responses: {
    202: accepted,
    400: problem("GitHub is not connected, or has not told the labels of the runner"),
    404: problem("No such runner"),
    409: problem("The runner is being changed already"),
  },
});

export const setParallelismHandler: RouteHandler<typeof setParallelismRoute> = async (c) => {
  const runner = await findRunner(c.req.valid("param").runnerId);
  if (!runner) return c.json(notFound, 404);
  if (!(await isGitHubConnected())) {
    return c.json(failure(OperationErrorCode.NotConnected, "GitHub is not connected"), 400);
  }
  // others would not take the same jobs
  if (!runner.customLabels) {
    return c.json(failure(OperationErrorCode.NotFound, "The labels are not known"), 400);
  }
  const { parallelism } = c.req.valid("json");
  try {
    return c.json(await start({ kind: OperationKind.Resize, ...runner, parallelism }), 202);
  } catch (error) {
    return c.json(inConflict(error), 409);
  }
};

export const changeRunnerRoute = createRoute({
  method: "post",
  path: "/{runnerId}/operations",
  operationId: "changeRunner",
  tags: ["Runner management"],
  summary:
    "Delete, start, stop or restart a runner once its jobs are done. FORGET deletes without asking GitHub",
  request: { params: RunnerIdParamSchema, body: jsonBody(RunnerActionRequestSchema) },
  responses: {
    202: accepted,
    404: problem("No such runner"),
    409: problem("The runner is being changed already"),
  },
});

export const changeRunnerHandler: RouteHandler<typeof changeRunnerRoute> = async (c) => {
  const runner = await findRunner(c.req.valid("param").runnerId);
  if (!runner) return c.json(notFound, 404);
  try {
    const directories = runner.instances.map(({ directory }) => directory);
    return c.json(await start({ ...runner, directories, kind: c.req.valid("json").kind }), 202);
  } catch (error) {
    return c.json(inConflict(error), 409);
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
    for (const origin of await listUnmanagedRunners()) {
      const { gitHubUrl } = await readRunnerConfig(origin);
      const traits = { gitHubUrl, customLabels: null, runnerGroupId: null };
      operations.push(await start({ kind: OperationKind.Import, ...traits, origin }));
    }
  } catch (error) {
    return c.json(inConflict(error), 409);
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

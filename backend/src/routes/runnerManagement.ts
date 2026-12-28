import { OpenAPIHono } from "@hono/zod-openapi";
import {
  cancelOperationHandler,
  cancelOperationRoute,
  changeRunnerHandler,
  changeRunnerRoute,
  importRunnersHandler,
  importRunnersRoute,
  retryOperationHandler,
  retryOperationRoute,
  scaleRunnersHandler,
  scaleRunnersRoute,
} from "../usecases/changeRunners";
import {
  getRunnerManagementHandler,
  getRunnerManagementRoute,
} from "../usecases/getRunnerManagement";

export const runnerGroups = new OpenAPIHono();
runnerGroups.openapi(getRunnerManagementRoute, getRunnerManagementHandler);
runnerGroups.openapi(scaleRunnersRoute, scaleRunnersHandler);

export const runnerOperations = new OpenAPIHono();
runnerOperations.openapi(importRunnersRoute, importRunnersHandler);
runnerOperations.openapi(changeRunnerRoute, changeRunnerHandler);

export const operations = new OpenAPIHono();
operations.openapi(retryOperationRoute, retryOperationHandler);
operations.openapi(cancelOperationRoute, cancelOperationHandler);

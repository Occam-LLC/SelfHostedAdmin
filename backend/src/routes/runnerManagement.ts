import { OpenAPIHono } from "@hono/zod-openapi";
import {
  addRunnerHandler,
  addRunnerRoute,
  cancelOperationHandler,
  cancelOperationRoute,
  changeRunnerHandler,
  changeRunnerRoute,
  importRunnersHandler,
  importRunnersRoute,
  retryOperationHandler,
  retryOperationRoute,
  setParallelismHandler,
  setParallelismRoute,
} from "../usecases/changeRunners";
import {
  getRunnerManagementHandler,
  getRunnerManagementRoute,
} from "../usecases/getRunnerManagement";

export const runnerManagement = new OpenAPIHono();
runnerManagement.openapi(getRunnerManagementRoute, getRunnerManagementHandler);

export const runnerOperations = new OpenAPIHono();
runnerOperations.openapi(addRunnerRoute, addRunnerHandler);
runnerOperations.openapi(setParallelismRoute, setParallelismHandler);
runnerOperations.openapi(importRunnersRoute, importRunnersHandler);
runnerOperations.openapi(changeRunnerRoute, changeRunnerHandler);

export const operations = new OpenAPIHono();
operations.openapi(retryOperationRoute, retryOperationHandler);
operations.openapi(cancelOperationRoute, cancelOperationHandler);

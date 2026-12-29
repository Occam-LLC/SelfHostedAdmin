import { OpenAPIHono } from "@hono/zod-openapi";
import {
  addRunnersHandler,
  addRunnersRoute,
  addToRunnerGroupHandler,
  addToRunnerGroupRoute,
  cancelOperationHandler,
  cancelOperationRoute,
  changeRunnerHandler,
  changeRunnerRoute,
  getRunnerGroupHandler,
  getRunnerGroupRoute,
  importRunnersHandler,
  importRunnersRoute,
  retryOperationHandler,
  retryOperationRoute,
} from "../usecases/changeRunners";
import {
  getRunnerManagementHandler,
  getRunnerManagementRoute,
} from "../usecases/getRunnerManagement";

export const runnerManagement = new OpenAPIHono();
runnerManagement.openapi(getRunnerManagementRoute, getRunnerManagementHandler);

export const runnerOperations = new OpenAPIHono();
runnerOperations.openapi(addRunnersRoute, addRunnersHandler);
runnerOperations.openapi(getRunnerGroupRoute, getRunnerGroupHandler);
runnerOperations.openapi(addToRunnerGroupRoute, addToRunnerGroupHandler);
runnerOperations.openapi(importRunnersRoute, importRunnersHandler);
runnerOperations.openapi(changeRunnerRoute, changeRunnerHandler);

export const operations = new OpenAPIHono();
operations.openapi(retryOperationRoute, retryOperationHandler);
operations.openapi(cancelOperationRoute, cancelOperationHandler);

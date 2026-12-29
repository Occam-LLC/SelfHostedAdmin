import { OpenAPIHono } from "@hono/zod-openapi";
import {
  getAppStatusHandler,
  getAppStatusRoute,
  listNewCommitsHandler,
  listNewCommitsRoute,
  restartAppHandler,
  restartAppRoute,
  updateAppHandler,
  updateAppRoute,
} from "../usecases/manageApp";
import {
  createGitHubAppHandler,
  createGitHubAppRoute,
  finishGitHubAppHandler,
  finishGitHubAppRoute,
  removeGitHubAppHandler,
  removeGitHubAppRoute,
} from "../usecases/manageGitHubApps";
import {
  connectGitHubHandler,
  connectGitHubRoute,
  disconnectGitHubHandler,
  disconnectGitHubRoute,
  getGitHubStatusHandler,
  getGitHubStatusRoute,
  listRepositoriesHandler,
  listRepositoriesRoute,
} from "../usecases/manageGitHubConnection";

export const gitHub = new OpenAPIHono();
gitHub.openapi(getGitHubStatusRoute, getGitHubStatusHandler);
gitHub.openapi(connectGitHubRoute, connectGitHubHandler);
gitHub.openapi(disconnectGitHubRoute, disconnectGitHubHandler);
gitHub.openapi(listRepositoriesRoute, listRepositoriesHandler);
gitHub.openapi(createGitHubAppRoute, createGitHubAppHandler);
gitHub.openapi(finishGitHubAppRoute, finishGitHubAppHandler);
gitHub.openapi(removeGitHubAppRoute, removeGitHubAppHandler);

export const app = new OpenAPIHono();
app.openapi(getAppStatusRoute, getAppStatusHandler);
app.openapi(listNewCommitsRoute, listNewCommitsHandler);
app.openapi(updateAppRoute, updateAppHandler);
app.openapi(restartAppRoute, restartAppHandler);

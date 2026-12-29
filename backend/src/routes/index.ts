import { swaggerUI } from "@hono/swagger-ui";
import { OpenAPIHono } from "@hono/zod-openapi";
import { rejectForeignSites } from "../lib/rejectForeignSites";
import jobs from "./jobs";
import { operations, runnerManagement, runnerOperations } from "./runnerManagement";
import runners from "./runners";
import { app, gitHub } from "./settings";
import storage from "./storage";
import system from "./system";

export const openApiInfo = {
  openapi: "3.1.0",
  info: { title: "SelfHostedAdmin API", version: "0.1.0" },
};

export const api = new OpenAPIHono();
api.use("/api/*", rejectForeignSites);
api.route("/api/runners", runners);
api.route("/api/runners", runnerOperations);
api.route("/api/runner-management", runnerManagement);
api.route("/api/operations", operations);
api.route("/api/jobs", jobs);
api.route("/api/github", gitHub);
api.route("/api/app", app);
api.route("/api/storage", storage);
api.route("/api/system", system);
api.doc31("/api/openapi.json", openApiInfo);
api.get("/api/docs", swaggerUI({ url: "/api/openapi.json" }));

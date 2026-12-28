import { swaggerUI } from "@hono/swagger-ui";
import { OpenAPIHono } from "@hono/zod-openapi";
import jobs from "./jobs";
import runners from "./runners";
import storage from "./storage";
import system from "./system";

export const openApiInfo = {
  openapi: "3.1.0",
  info: { title: "SelfHostedAdmin API", version: "0.1.0" },
};

export const api = new OpenAPIHono();
api.route("/api/runners", runners);
api.route("/api/jobs", jobs);
api.route("/api/storage", storage);
api.route("/api/system", system);
api.doc31("/api/openapi.json", openApiInfo);
api.get("/api/docs", swaggerUI({ url: "/api/openapi.json" }));

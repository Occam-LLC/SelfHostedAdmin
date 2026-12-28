import { OpenAPIHono } from "@hono/zod-openapi";
import { listJobsHandler, listJobsRoute } from "../usecases/listJobs";

const app = new OpenAPIHono();
app.openapi(listJobsRoute, listJobsHandler);
export default app;

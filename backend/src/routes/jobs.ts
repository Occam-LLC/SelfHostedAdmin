import { OpenAPIHono } from "@hono/zod-openapi";
import { getJobHandler, getJobRoute } from "../usecases/getJob";
import { getJobLogHandler, getJobLogRoute } from "../usecases/getJobLog";
import { listJobsHandler, listJobsRoute } from "../usecases/listJobs";
import { streamJobLogHandler, streamJobLogRoute } from "../usecases/streamJobLog";

const app = new OpenAPIHono();
app.openapi(listJobsRoute, listJobsHandler);
app.openapi(getJobRoute, getJobHandler);
app.openapi(getJobLogRoute, getJobLogHandler);
app.openapi(streamJobLogRoute, streamJobLogHandler);
export default app;

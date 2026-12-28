import { OpenAPIHono } from "@hono/zod-openapi";
import { listRunnersHandler, listRunnersRoute } from "../usecases/listRunners";
import { streamRunnerLogHandler, streamRunnerLogRoute } from "../usecases/streamRunnerLog";

const app = new OpenAPIHono();
app.openapi(listRunnersRoute, listRunnersHandler);
app.openapi(streamRunnerLogRoute, streamRunnerLogHandler);
export default app;

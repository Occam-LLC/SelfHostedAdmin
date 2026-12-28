import { OpenAPIHono } from "@hono/zod-openapi";
import { listRunnersHandler, listRunnersRoute } from "../usecases/listRunners";

const app = new OpenAPIHono();
app.openapi(listRunnersRoute, listRunnersHandler);
export default app;

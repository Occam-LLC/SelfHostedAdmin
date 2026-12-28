import { OpenAPIHono } from "@hono/zod-openapi";
import { getSystemHandler, getSystemRoute } from "../usecases/getSystem";

const app = new OpenAPIHono();
app.openapi(getSystemRoute, getSystemHandler);
export default app;

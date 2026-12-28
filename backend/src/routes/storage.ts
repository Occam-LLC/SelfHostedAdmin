import { OpenAPIHono } from "@hono/zod-openapi";
import { getStorageHandler, getStorageRoute } from "../usecases/getStorage";

const app = new OpenAPIHono();
app.openapi(getStorageRoute, getStorageHandler);
export default app;

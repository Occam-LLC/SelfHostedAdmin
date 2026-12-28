import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { readSystem } from "../gateways/system";
import { SystemSchema } from "../schemas/system";

export const getSystemRoute = createRoute({
  method: "get",
  path: "/",
  operationId: "getSystem",
  tags: ["System"],
  summary: "Get the load of this machine",
  responses: {
    200: {
      description: "Machine load",
      content: { "application/json": { schema: SystemSchema } },
    },
  },
});

export const getSystemHandler: RouteHandler<typeof getSystemRoute> = async (c) =>
  c.json(await readSystem(), 200);

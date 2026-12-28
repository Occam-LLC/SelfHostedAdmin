import { readFile } from "node:fs/promises";
import { createRoute, RouteHandler, z } from "@hono/zod-openapi";
import { stream } from "hono/streaming";
import { HTTPException } from "hono/http-exception";
import { findSavedLogPages } from "../repositories/jobLogs";
import { JobIdParamSchema } from "../schemas/job";

export const getJobLogRoute = createRoute({
  method: "get",
  path: "/{jobId}/log",
  operationId: "getJobLog",
  tags: ["Jobs"],
  summary: "Get the whole recorded log of a job as plain text",
  request: { params: JobIdParamSchema },
  responses: {
    200: {
      description: "The log",
      content: { "text/plain": { schema: z.string().openapi("LogText") } },
    },
    404: { description: "No log was recorded for this job" },
  },
});

export const getJobLogHandler: RouteHandler<typeof getJobLogRoute> = async (c) => {
  const pages = await findSavedLogPages(c.req.valid("param").jobId);
  if (pages.length === 0) throw new HTTPException(404, { message: "log not found" });
  // a job's output must never run as a page of this site
  c.header("Content-Type", "text/plain; charset=utf-8");
  c.header("X-Content-Type-Options", "nosniff");
  return stream(c, async (output) => {
    for (const page of pages) {
      // decoding drops the byte order mark every page starts with
      await output.write(new TextDecoder().decode(await readFile(page)));
    }
  });
};

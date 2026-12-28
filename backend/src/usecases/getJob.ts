import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { listCommandLines } from "../gateways/processes";
import { env } from "../lib/env";
import { findRunnerDirectories } from "../repositories/runnerFiles";
import { JobDetailSchema, JobIdParamSchema } from "../schemas/job";
import { readJobDetail } from "../services/jobs/readJobDetail";

export const getJobRoute = createRoute({
  method: "get",
  path: "/{jobId}",
  operationId: "getJob",
  tags: ["Jobs"],
  summary: "Get one job with its steps and caches",
  request: { params: JobIdParamSchema },
  responses: {
    200: { description: "The job", content: { "application/json": { schema: JobDetailSchema } } },
    404: { description: "No worker log of this job remains" },
  },
});

export const getJobHandler: RouteHandler<typeof getJobRoute> = async (c) => {
  const { jobId } = c.req.valid("param");
  const [directories, commandLines] = await Promise.all([
    findRunnerDirectories(env.RUNNERS_ROOT),
    listCommandLines(),
  ]);
  for (const directory of directories) {
    const job = await readJobDetail(directory, jobId, commandLines);
    if (job) return c.json(job, 200);
  }
  throw new HTTPException(404, { message: "job not found" });
};

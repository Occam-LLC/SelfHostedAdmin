import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { listCommandLines } from "../gateways/processes";
import { JobDetailSchema, JobIdParamSchema } from "../schemas/job";
import { readJobDetail } from "../services/jobs/readJobDetail";
import { listRunnerGroups } from "../services/runners/listRunnerGroups";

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
  const [runners, commandLines] = await Promise.all([listRunnerGroups(), listCommandLines()]);
  for (const { id, instances, removedInstances } of runners) {
    for (const { directory, name, number } of [...instances, ...removedInstances]) {
      const job = await readJobDetail(directory, jobId, commandLines);
      if (job) return c.json({ ...job, runnerId: id, instance: { name, number } }, 200);
    }
  }
  throw new HTTPException(404, { message: "job not found" });
};

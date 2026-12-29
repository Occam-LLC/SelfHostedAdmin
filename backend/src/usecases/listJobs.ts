import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { listCommandLines } from "../gateways/processes";
import { JobListSchema } from "../schemas/job";
import { RunnerStatus } from "../schemas/runner";
import { readJobHistory } from "../services/jobs/readJobHistory";
import { detectStatus } from "../services/runners/detectStatus";
import { listRunnerGroups } from "../services/runners/listRunnerGroups";

const HISTORY_MS = 30 * 24 * 60 * 60 * 1000;

export const listJobsRoute = createRoute({
  method: "get",
  path: "/",
  operationId: "listJobs",
  tags: ["Jobs"],
  summary: "List the jobs run on this machine in the last 30 days, newest first",
  responses: {
    200: {
      description: "Job history",
      content: { "application/json": { schema: JobListSchema } },
    },
  },
});

export const listJobsHandler: RouteHandler<typeof listJobsRoute> = async (c) => {
  const [runners, commandLines] = await Promise.all([listRunnerGroups(), listCommandLines()]);
  const since = Date.now() - HISTORY_MS;
  const histories = await Promise.all(
    runners.flatMap(({ id, instances, removedInstances }) =>
      [...instances, ...removedInstances].map(async ({ directory, name, number }) => {
        const isBusy = detectStatus(directory, commandLines) === RunnerStatus.Busy;
        const jobs = await readJobHistory(directory, since, isBusy);
        return jobs.map((job) => ({ ...job, runnerId: id, instance: { name, number } }));
      }),
    ),
  );
  const jobs = histories.flat().sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return c.json({ jobs }, 200);
};

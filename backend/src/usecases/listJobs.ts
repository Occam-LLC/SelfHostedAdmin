import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { listCommandLines } from "../gateways/processes";
import { listManagedRunners, listRemovedRunners } from "../repositories/managedRunners";
import { JobListSchema } from "../schemas/job";
import { RunnerStatus } from "../schemas/runner";
import { readJobHistory } from "../services/jobs/readJobHistory";
import { detectStatus } from "../services/runners/detectStatus";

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
  const [managed, removed, commandLines] = await Promise.all([
    listManagedRunners(),
    listRemovedRunners(),
    listCommandLines(),
  ]);
  const since = Date.now() - HISTORY_MS;
  const histories = await Promise.all(
    [...managed, ...removed].map((directory) =>
      readJobHistory(directory, since, detectStatus(directory, commandLines) === RunnerStatus.Busy),
    ),
  );
  const jobs = histories.flat().sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return c.json({ jobs }, 200);
};

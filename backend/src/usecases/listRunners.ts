import { basename } from "node:path";
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { listCommandLines } from "../gateways/processes";
import { env } from "../lib/env";
import { findCacheRecord } from "../repositories/cacheRecords";
import {
  findRunnerDirectories,
  readLatestWorkerLog,
  readRunnerConfig,
  readServiceLog,
} from "../repositories/runnerFiles";
import { JobSchema, RunnerListSchema, RunnerResponse, RunnerStatus } from "../schemas/runner";
import { detectStatus } from "../services/runners/detectStatus";
import { parseWorkerLog } from "../services/runners/parseWorkerLog";

export const listRunnersRoute = createRoute({
  method: "get",
  path: "/",
  operationId: "listRunners",
  tags: ["Runners"],
  summary: "List the runners installed on this machine",
  responses: {
    200: {
      description: "Runners and what each one is doing",
      content: { "application/json": { schema: RunnerListSchema } },
    },
  },
});

export const listRunnersHandler: RouteHandler<typeof listRunnersRoute> = async (c) => {
  const [directories, commandLines] = await Promise.all([
    findRunnerDirectories(env.RUNNERS_ROOT),
    listCommandLines(),
  ]);
  const runners = await Promise.all(
    directories.map(async (directory): Promise<RunnerResponse> => {
      const config = await readRunnerConfig(directory);
      const status = detectStatus(directory, commandLines);
      const log = status === RunnerStatus.Busy ? await readLatestWorkerLog(directory) : undefined;
      const job = log && parseWorkerLog(log.name, log.text);
      const record = job?.recordId ? await findCacheRecord(job.recordId) : undefined;
      const versions = [
        ...(await readServiceLog(directory)).matchAll(/runner version: '([\d.]+)'/g),
      ];
      return {
        version: versions.at(-1)?.[1] ?? null,
        id: basename(directory),
        directory,
        name: config.agentName,
        agentId: config.agentId,
        gitHubUrl: config.gitHubUrl,
        status,
        currentJob: job ? JobSchema.parse({ ...job, caches: record?.lookups ?? null }) : null,
      };
    }),
  );
  return c.json({ runners }, 200);
};

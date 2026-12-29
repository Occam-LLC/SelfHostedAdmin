import { basename } from "node:path";
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { listCommandLines } from "../gateways/processes";
import {
  listManagedRunners,
  listRemovedRunners,
  readAddedAt,
  readCustomLabels,
  readRemoval,
} from "../repositories/managedRunners";
import {
  findLatestWorkerLog,
  readRunnerConfig,
  readServiceLog,
  readWorkerLog,
} from "../repositories/runnerFiles";
import {
  RemovedRunnerResponse,
  RunnerListSchema,
  RunnerResponse,
  RunnerStatus,
} from "../schemas/runner";
import { detectStatus } from "../services/runners/detectStatus";
import { findFirstJobStart } from "../services/jobs/parseServiceLog";
import { parseWorkerLog } from "../services/runners/parseWorkerLog";
import { updateLabels } from "../services/runners/updateLabels";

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
  const [directories, archives, commandLines] = await Promise.all([
    listManagedRunners(),
    listRemovedRunners(),
    listCommandLines(),
  ]);
  // the list must not wait for GitHub, so new labels show up in the next one
  void updateLabels(directories);
  const runners = await Promise.all(
    directories.map(async (directory): Promise<RunnerResponse> => {
      const config = await readRunnerConfig(directory);
      const status = detectStatus(directory, commandLines);
      const log = status === RunnerStatus.Busy ? await findLatestWorkerLog(directory) : undefined;
      const job = log && parseWorkerLog(log.name, await readWorkerLog(directory, log));
      const serviceLog = await readServiceLog(directory);
      const versions = [...serviceLog.matchAll(/runner version: '([\d.]+)'/g)];
      return {
        version: versions.at(-1)?.[1] ?? null,
        id: basename(directory),
        directory,
        name: config.agentName,
        agentId: config.agentId,
        gitHubUrl: config.gitHubUrl,
        status,
        currentJob: job ?? null,
        hasHistory: serviceLog !== "",
        firstJobAt: findFirstJobStart(serviceLog),
        addedAt: await readAddedAt(directory),
        customLabels: await readCustomLabels(directory),
      };
    }),
  );
  const removed = await Promise.all(
    archives.map(async (archive): Promise<RemovedRunnerResponse> => ({
      id: basename(archive),
      name: (await readRunnerConfig(archive)).agentName,
      firstJobAt: findFirstJobStart(await readServiceLog(archive)),
      customLabels: await readCustomLabels(archive),
      ...(await readRemoval(archive)),
    })),
  );
  return c.json({ runners, removed }, 200);
};

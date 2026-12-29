import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { listCommandLines } from "../gateways/processes";
import { readAddedAt, readRemoval } from "../repositories/managedRunners";
import { findLatestWorkerLog, readServiceLog, readWorkerLog } from "../repositories/runnerFiles";
import { InstanceResponse, RunnerListSchema, RunnerStatus } from "../schemas/runner";
import { detectStatus } from "../services/runners/detectStatus";
import { findFirstJobStart } from "../services/jobs/parseServiceLog";
import { parseWorkerLog } from "../services/runners/parseWorkerLog";
import { NumberedInstance, toKey } from "../services/runners/groupInstances";
import { listRunnerGroups } from "../services/runners/listRunnerGroups";
import { listOperations } from "../services/operations/runOperations";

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

async function describeInstance(
  { directory, name, number }: NumberedInstance,
  commandLines: string[],
): Promise<InstanceResponse> {
  const status = detectStatus(directory, commandLines);
  const log = status === RunnerStatus.Busy ? await findLatestWorkerLog(directory) : undefined;
  const job = log && parseWorkerLog(log.name, await readWorkerLog(directory, log));
  const serviceLog = await readServiceLog(directory);
  const versions = [...serviceLog.matchAll(/runner version: '([\d.]+)'/g)];
  return {
    name,
    number,
    directory,
    status,
    currentJob: job ?? null,
    version: versions.at(-1)?.[1] ?? null,
    hasHistory: serviceLog !== "",
    firstJobAt: findFirstJobStart(serviceLog),
    addedAt: await readAddedAt(directory),
  };
}

const describeRemoved = async ({ directory, name, number }: NumberedInstance) => ({
  name,
  number,
  firstJobAt: findFirstJobStart(await readServiceLog(directory)),
  ...(await readRemoval(directory)),
});

export const listRunnersHandler: RouteHandler<typeof listRunnersRoute> = async (c) => {
  const [groups, commandLines] = await Promise.all([listRunnerGroups(), listCommandLines()]);
  const operations = listOperations();
  const described = await Promise.all(
    groups.map(async (group) => {
      const operation = operations.find((item) => !item.error && toKey(item) === toKey(group));
      return {
        id: group.id,
        otherIds: group.otherIds,
        name: group.name,
        gitHubUrl: group.gitHubUrl,
        customLabels: group.customLabels,
        parallelism: operation?.parallelism ?? group.instances.length,
        instances: await Promise.all(
          group.instances.map((instance) => describeInstance(instance, commandLines)),
        ),
        removedInstances: await Promise.all(group.removedInstances.map(describeRemoved)),
      };
    }),
  );
  const runners = described.filter(({ instances }) => instances.length > 0);
  const removed = described
    .filter(({ instances }) => instances.length === 0)
    .map(({ id, otherIds, name, removedInstances }) => ({ id, otherIds, name, removedInstances }));
  return c.json({ runners, removed }, 200);
};

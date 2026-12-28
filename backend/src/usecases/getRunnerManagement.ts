import { cpus } from "node:os";
import { basename } from "node:path";
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { jsonResponse } from "../lib/problem";
import { readGitHubConnection } from "../repositories/gitHubToken";
import { listUnmanagedRunners } from "../repositories/managedRunners";
import { readRunnerConfig } from "../repositories/runnerFiles";
import { RunnerManagementSchema } from "../schemas/runnerGroup";
import { listOperations } from "../services/operations/runOperations";
import { listRunnerGroups } from "../services/runners/listRunnerGroups";

export const getRunnerManagementRoute = createRoute({
  method: "get",
  path: "/",
  operationId: "getRunnerManagement",
  tags: ["Runner management"],
  summary: "Get the runner groups and the changes going on",
  responses: { 200: jsonResponse("Groups and changes", RunnerManagementSchema) },
});

export const getRunnerManagementHandler: RouteHandler<typeof getRunnerManagementRoute> = async (
  c,
) => {
  const isConnected = Boolean(await readGitHubConnection());
  const [groups, unmanaged] = await Promise.all([
    isConnected ? listRunnerGroups() : [],
    listUnmanagedRunners(),
  ]);
  const body = {
    isConnected,
    maxParallelism: cpus().length,
    groups: groups.map(({ directories, ...group }) => ({
      ...group,
      runnerIds: directories.map((directory) => basename(directory)),
    })),
    operations: listOperations(),
    unmanaged: await Promise.all(
      unmanaged.map(async (directory) => {
        const { agentName, gitHubUrl } = await readRunnerConfig(directory);
        return { directory, name: agentName, gitHubUrl };
      }),
    ),
  };
  return c.json(body, 200);
};

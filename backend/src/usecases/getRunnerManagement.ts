import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { isGitHubConnected } from "../gateways/gitHub";
import { jsonResponse } from "../lib/problem";
import { listUnmanagedRunners } from "../repositories/managedRunners";
import { readRunnerConfig } from "../repositories/runnerFiles";
import { RunnerManagementSchema } from "../schemas/runnerManagement";
import { describeOperations } from "../services/operations/describeOperations";

export const getRunnerManagementRoute = createRoute({
  method: "get",
  path: "/",
  operationId: "getRunnerManagement",
  tags: ["Runner management"],
  summary: "Get the changes going on and what can be changed",
  responses: { 200: jsonResponse("Changes", RunnerManagementSchema) },
});

export const getRunnerManagementHandler: RouteHandler<typeof getRunnerManagementRoute> = async (
  c,
) => {
  const unmanaged = await listUnmanagedRunners();
  const body = {
    isConnected: await isGitHubConnected(),
    operations: await describeOperations(),
    unmanaged: await Promise.all(
      unmanaged.map(async (directory) => {
        const { agentName, gitHubUrl } = await readRunnerConfig(directory);
        return { directory, name: agentName, gitHubUrl };
      }),
    ),
  };
  return c.json(body, 200);
};

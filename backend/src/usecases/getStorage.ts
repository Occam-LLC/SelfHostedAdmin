import { basename } from "node:path";
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { env } from "../lib/env";
import { findRunnerDirectories } from "../repositories/runnerFiles";
import { StorageSchema } from "../schemas/storage";
import { measureStorage } from "../services/storage/measureStorage";

// walking every file of a work folder is slow and competes with running jobs
const REUSE_MS = 10 * 60 * 1000;

export const getStorageRoute = createRoute({
  method: "get",
  path: "/",
  operationId: "getStorage",
  tags: ["Storage"],
  summary: "Get the disk space the runners' work folders take, measured at most every 10 minutes",
  responses: {
    200: {
      description: "Disk usage by runner and folder",
      content: { "application/json": { schema: StorageSchema } },
    },
  },
});

async function measureAll() {
  const directories = await findRunnerDirectories(env.RUNNERS_ROOT);
  const items = (await Promise.all(directories.map(measureStorage))).flat();
  const runnerIds = directories.map((directory) => basename(directory));
  return { measuredAt: new Date().toISOString(), runnerIds, items };
}

let latest: { startedAt: number; result: ReturnType<typeof measureAll> } | undefined;

export const getStorageHandler: RouteHandler<typeof getStorageRoute> = async (c) => {
  if (!latest || Date.now() - latest.startedAt > REUSE_MS) {
    latest = { startedAt: Date.now(), result: measureAll() };
  }
  const current = latest;
  try {
    return c.json(await current.result, 200);
  } catch (error) {
    // let the next request try again
    if (latest === current) latest = undefined;
    throw error;
  }
};

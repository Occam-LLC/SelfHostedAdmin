import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { listManagedRunners } from "../repositories/managedRunners";
import { StorageItem, StorageSchema } from "../schemas/storage";
import { listRunnerGroups } from "../services/runners/listRunnerGroups";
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
  const directories = await listManagedRunners();
  const measured = await Promise.all(
    directories.map(async (directory) => [directory, await measureStorage(directory)] as const),
  );
  return { measuredAt: new Date().toISOString(), byDirectory: new Map(measured) };
}

let latest: { startedAt: number; result: ReturnType<typeof measureAll> } | undefined;

async function measureOrReuse() {
  if (!latest || Date.now() - latest.startedAt > REUSE_MS) {
    latest = { startedAt: Date.now(), result: measureAll() };
  }
  const current = latest;
  try {
    return await current.result;
  } catch (error) {
    // let the next request try again
    if (latest === current) latest = undefined;
    throw error;
  }
}

export const getStorageHandler: RouteHandler<typeof getStorageRoute> = async (c) => {
  const [{ measuredAt, byDirectory }, runners] = await Promise.all([
    measureOrReuse(),
    listRunnerGroups(),
  ]);
  const runnerIds: string[] = [];
  const items = runners.flatMap(({ id, instances }) => {
    const measured = instances.flatMap(({ directory }) => byDirectory.get(directory) ?? []);
    if (instances.some(({ directory }) => byDirectory.has(directory))) runnerIds.push(id);
    // each instance has a work folder, and a repository has one in several of them
    const sums = new Map<string, StorageItem>();
    for (const { kind, name, sizeBytes } of measured) {
      const key = `${kind} ${name}`;
      const sum = sums.get(key) ?? { runnerId: id, kind, name, sizeBytes: 0 };
      sums.set(key, { ...sum, sizeBytes: sum.sizeBytes + sizeBytes });
    }
    return [...sums.values()].sort((a, b) => b.sizeBytes - a.sizeBytes);
  });
  return c.json({ measuredAt, runnerIds, items }, 200);
};

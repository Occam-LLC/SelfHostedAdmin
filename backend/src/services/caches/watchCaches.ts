import { findRunnerDirectories } from "../../repositories/runnerFiles";
import { recordCaches } from "./recordCaches";

const READ_INTERVAL_MS = 1000;

/** Records the cache lookups of every runner under `root` until `signal` aborts. */
export async function watchCaches(root: string, signal: AbortSignal) {
  const recorders = new Map<string, ReturnType<typeof recordCaches>>();
  const reported = new Set<string>();
  // the same failure repeats every second, so it is logged once
  const report = (source: string, error: unknown) => {
    const message = `could not record the caches of ${source}: ${String(error)}`;
    if (!reported.has(message)) console.error(message);
    reported.add(message);
  };

  while (!signal.aborted) {
    const directories = await findRunnerDirectories(root).catch((error: unknown) => {
      report(root, error);
      return [];
    });
    await Promise.all(
      directories.map(async (directory) => {
        const recorder = recorders.get(directory) ?? recordCaches(directory);
        recorders.set(directory, recorder);
        try {
          await recorder.read();
        } catch (error) {
          report(directory, error);
          recorders.delete(directory);
          await recorder.close().catch(() => {});
        }
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, READ_INTERVAL_MS));
  }
  await Promise.all([...recorders.values()].map((recorder) => recorder.close()));
}

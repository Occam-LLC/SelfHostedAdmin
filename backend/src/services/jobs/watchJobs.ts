import { findRunnerDirectories } from "../../repositories/runnerFiles";
import { pruneLogs } from "../../repositories/jobLogs";
import { recordJobs } from "./recordJobs";

const READ_INTERVAL_MS = 500;
const PRUNE_INTERVAL_MS = 60_000;

/** Records the jobs of every runner under `root` until `signal` aborts. */
export async function watchJobs(root: string, signal: AbortSignal) {
  const recorders = new Map<string, ReturnType<typeof recordJobs>>();
  const reported = new Set<string>();
  // the same failure repeats on every read, so it is logged once
  const report = (source: string, error: unknown) => {
    const message = `could not record the jobs of ${source}: ${String(error)}`;
    if (!reported.has(message)) console.error(message);
    reported.add(message);
  };

  let prunedAt = 0;
  while (!signal.aborted) {
    const directories = await findRunnerDirectories(root).catch((error: unknown) => {
      report(root, error);
      return undefined;
    });
    for (const [directory, recorder] of recorders) {
      if (!directories || directories.includes(directory)) continue;
      // the runner has been removed
      recorders.delete(directory);
      await recorder.close().catch(() => {});
    }
    await Promise.all(
      (directories ?? []).map(async (directory) => {
        const recorder = recorders.get(directory) ?? recordJobs(directory);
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
    if (Date.now() - prunedAt > PRUNE_INTERVAL_MS) {
      prunedAt = Date.now();
      const recording = [...recorders.values()].flatMap(({ jobRecordId }) => jobRecordId ?? []);
      await pruneLogs(new Set(recording)).catch((error: unknown) => report("old logs", error));
    }
    await new Promise((resolve) => setTimeout(resolve, READ_INTERVAL_MS));
  }
  await Promise.all([...recorders.values()].map((recorder) => recorder.close()));
}

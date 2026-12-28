import { constants, existsSync } from "node:fs";
import { mkdir, open, readdir, rm, stat, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { env } from "../lib/env";

const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const KEEP_BYTES = 1024 ** 3;
// the runner starts another page once this much is written
const FULL_PAGE_BYTES = 8 * 1024 * 1024;
const PAGE_NAME = /^\d+\.log$/;
const COMPLETE_NAME = "complete";

const root = () => join(env.DATA_DIR, "logs");

// the runner names pages {timelineId}_{recordId}_{pageNumber}.log
const savedName = (runnerPage: string) => basename(runnerPage).split("_").at(-1) ?? "";

/**
 * Copies bytes of a runner's log page to the same place in our copy of it.
 * Writing them again after a restart changes nothing.
 */
export async function saveLogBytes(
  jobId: string,
  runnerPage: string,
  position: number,
  bytes: Uint8Array,
) {
  const directory = join(root(), jobId);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const file = await open(
    join(directory, savedName(runnerPage)),
    constants.O_WRONLY | constants.O_CREAT,
    0o600,
  );
  try {
    for (let written = 0; written < bytes.length;) {
      const rest = bytes.length - written;
      written += (await file.write(bytes, written, rest, position + written)).bytesWritten;
    }
  } finally {
    await file.close();
  }
}

/** Notes that a job's log was read to its end, which was in `lastPage`. */
export async function markLogComplete(jobId: string, lastPage: string) {
  const directory = join(root(), jobId);
  const newest = (await findSavedLogPages(jobId)).at(-1);
  // a page saved before a restart can have been deleted before the rest of it was read
  if (newest && Number.parseInt(basename(newest)) <= Number.parseInt(savedName(lastPage)))
    await writeFile(join(directory, COMPLETE_NAME), "", { mode: 0o600 });
}

/** Returns the pages of a job's saved log, oldest first, or nothing when it was not recorded. */
export async function findSavedLogPages(jobId: string) {
  const directory = join(root(), jobId);
  const names = await readdir(directory).catch(() => []);
  return names
    .filter((name) => PAGE_NAME.test(name))
    .sort((a, b) => Number.parseInt(a) - Number.parseInt(b))
    .map((name) => join(directory, name));
}

/** Returns whether a job's saved log reaches its end and lacks nothing before, or undefined without one. */
export async function readSavedLogState(jobId: string) {
  const pages = await findSavedLogPages(jobId);
  const newest = pages.at(-1);
  if (!newest) return undefined;
  const stats = await Promise.all(pages.map((page) => stat(page)));
  return {
    // pages are numbered from 1, and each but the last was full when the runner deleted it
    hasGap:
      Number.parseInt(basename(newest)) !== pages.length ||
      stats.slice(0, -1).some(({ size }) => size < FULL_PAGE_BYTES),
    // after a full page there is always another
    reachesEnd:
      existsSync(join(root(), jobId, COMPLETE_NAME)) && stats.at(-1)!.size < FULL_PAGE_BYTES,
    writtenAt: stats.at(-1)!.mtimeMs,
  };
}

/**
 * Deletes logs older than the history, and the oldest ones beyond 1 GB in total.
 * Logs still being recorded stay: writing on after a deletion would leave a hole.
 */
export async function pruneLogs(recording: ReadonlySet<string>) {
  const jobIds = await readdir(root()).catch(() => []);
  const logs = await Promise.all(
    jobIds.map(async (jobId) => {
      const pages = await Promise.all((await findSavedLogPages(jobId)).map((page) => stat(page)));
      return {
        jobId,
        writtenAt: Math.max(0, ...pages.map((page) => page.mtimeMs)),
        size: pages.reduce((sum, page) => sum + page.size, 0),
      };
    }),
  );
  let total = 0;
  logs.sort((a, b) => b.writtenAt - a.writtenAt);
  for (const { jobId, writtenAt, size } of logs) {
    total += size;
    if (writtenAt < Date.now() - KEEP_MS || (total > KEEP_BYTES && !recording.has(jobId))) {
      await rm(join(root(), jobId), { recursive: true, force: true });
    }
  }
}

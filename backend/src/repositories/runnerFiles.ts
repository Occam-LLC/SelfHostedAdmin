import { existsSync } from "node:fs";
import { open, readdir, readFile, stat } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { z } from "zod";

const RunnerConfigSchema = z.object({
  agentId: z.coerce.number().int(),
  agentName: z.string(),
  gitHubUrl: z.url(),
  workFolder: z.string().min(1).default("_work"),
});

/** Returns every directory directly under `root` that holds a configured runner. */
export async function findRunnerDirectories(root: string) {
  const entries = await readdir(root, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(root, entry.name))
    .filter((directory) => existsSync(join(directory, ".runner")))
    .sort();
}

/** Reads the registration info of the runner installed in `directory`. */
export async function readRunnerConfig(directory: string) {
  const text = await readFile(join(directory, ".runner"), "utf8");
  // config.sh writes the file with a byte order mark, which JSON.parse rejects
  return RunnerConfigSchema.parse(JSON.parse(text.replace(/^\uFEFF/, "")));
}

/** Returns every directory directly under a runner's work folder. */
export async function findWorkDirectories(directory: string) {
  const { workFolder } = await readRunnerConfig(directory);
  const work = resolve(directory, workFolder);
  if (!existsSync(work)) return [];
  return (await readdir(work, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(work, entry.name));
}

/** The log of one job. `name` is its first file; the runner continues a full file in another. */
export interface WorkerLog {
  name: string;
  files: string[];
}

// 8 MB unless the machine sets WORKER_LOGSIZE, which counts in whole megabytes
const SMALLEST_FULL_WORKER_LOG_BYTES = 1024 * 1024;
// a worker logs its version right after it has started, long before the first file is full
const WORKER_START = / Worker\] Version: |JobRunner\] Job ID /;
const WORKER_START_BYTES = 64 * 1024;

// what a file is does not change once the runner has moved on to a newer one
const possiblyFull = new Map<string, boolean>();
const startingFiles = new Set<string>();

async function canBeFull(directory: string, file: string, isNewest: boolean) {
  const path = join(directory, "_diag", file);
  const known = possiblyFull.get(path);
  if (known !== undefined) return known;
  const full = (await getWorkerLogSize(directory, file)) >= SMALLEST_FULL_WORKER_LOG_BYTES;
  if (!isNewest) possiblyFull.set(path, full);
  return full;
}

/** Tells the log of a new job from the continuation of the previous one. */
async function startsJob(directory: string, file: string) {
  const path = join(directory, "_diag", file);
  if (startingFiles.has(path)) return true;
  const handle = await open(path).catch(() => undefined);
  if (!handle) return false;
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(WORKER_START_BYTES));
    const starts = WORKER_START.test(buffer.toString("utf8", 0, bytesRead));
    if (starts) startingFiles.add(path);
    return starts;
  } finally {
    await handle.close();
  }
}

/** Returns the worker logs, oldest first. */
export async function listWorkerLogs(directory: string) {
  const diag = join(directory, "_diag");
  if (!existsSync(diag)) return [];
  // names embed a UTC timestamp, so lexical order is time order
  const files = (await readdir(diag))
    .filter((file) => file.startsWith("Worker_") && file.endsWith(".log"))
    .sort();
  const full = await Promise.all(
    files.map((file, index) => canBeFull(directory, file, index === files.length - 1)),
  );

  const logs: WorkerLog[] = [];
  for (const [index, file] of files.entries()) {
    const last = logs.at(-1);
    // a large log can also just have ended
    if (last && full[index - 1] && !(await startsJob(directory, file))) last.files.push(file);
    else logs.push({ name: file, files: [file] });
  }
  return logs;
}

/** Returns the newest worker log, or undefined when the runner has never run a job. */
export async function findLatestWorkerLog(directory: string) {
  return (await listWorkerLogs(directory)).at(-1);
}

/**
 * Reads the console output of the runner's service, or an empty string when there is none.
 * Only launchd services write it to a file.
 */
export async function readServiceLog(directory: string) {
  const serviceFile = join(directory, ".service");
  if (!existsSync(serviceFile)) return "";
  // holds the path of ~/Library/LaunchAgents/<name>.plist
  const plist = (await readFile(serviceFile, "utf8")).trim();
  const log = join(dirname(plist), "..", "Logs", basename(plist, ".plist"), "stdout.log");
  return existsSync(log) ? await readFile(log, "utf8") : "";
}

/** Returns the size of a worker log file, or 0 when the runner has just deleted it. */
export async function getWorkerLogSize(directory: string, file: string) {
  return (await stat(join(directory, "_diag", file)).catch(() => undefined))?.size ?? 0;
}

export async function readWorkerLog(directory: string, { files }: WorkerLog) {
  const texts = await Promise.all(
    files.map((file) => readFile(join(directory, "_diag", file), "utf8")),
  );
  return texts.join("");
}

/** Returns the live log pages of one timeline record, oldest first. */
export async function findLogPages(directory: string, recordId: string) {
  const pages = join(directory, "_diag", "pages");
  if (!existsSync(pages)) return [];
  // named {timelineId}_{recordId}_{pageNumber}.log
  const pageNumber = (file: string) => Number(file.slice(file.lastIndexOf("_") + 1, -4));
  return (await readdir(pages))
    .filter((file) => file.includes(`_${recordId}_`) && file.endsWith(".log"))
    .sort((a, b) => pageNumber(a) - pageNumber(b))
    .map((file) => join(pages, file));
}

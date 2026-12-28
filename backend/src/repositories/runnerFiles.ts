import { existsSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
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

/** Returns the worker log file names, oldest first. */
export async function listWorkerLogs(directory: string) {
  const diag = join(directory, "_diag");
  if (!existsSync(diag)) return [];
  // names embed a UTC timestamp, so lexical order is time order
  return (await readdir(diag))
    .filter((file) => file.startsWith("Worker_") && file.endsWith(".log"))
    .sort();
}

/** Returns the newest worker log file name, or undefined when the runner has never run a job. */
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

export async function getWorkerLogSize(directory: string, name: string) {
  return (await stat(join(directory, "_diag", name))).size;
}

export async function readLatestWorkerLog(directory: string) {
  const name = await findLatestWorkerLog(directory);
  return name ? { name, text: await readFile(join(directory, "_diag", name), "utf8") } : undefined;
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

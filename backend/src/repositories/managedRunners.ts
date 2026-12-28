import { existsSync } from "node:fs";
import {
  copyFile,
  cp,
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { z } from "zod";
import { env } from "../lib/env";
import { readJson, writeJson } from "../lib/jsonFile";
import { findRunnerDirectories } from "./runnerFiles";

const HISTORY_MS = 30 * 24 * 60 * 60 * 1000;
/** Marks a runner that is not ready yet or is being removed. */
const UNLISTED = ".selfhostedadmin-unlisted";

/** Says when an archived runner came and went. */
const REMOVED = "removed.json";
const RemovedSchema = z.object({ addedAt: z.iso.datetime(), removedAt: z.iso.datetime() });

const removedRoot = () => join(env.DATA_DIR, "removed-runners");
const isUnlisted = (directory: string) => existsSync(join(directory, UNLISTED));

async function listDirectories(root: string) {
  if (!existsSync(root)) return [];
  const entries = await readdir(root, { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).map((entry) => join(root, entry.name));
}

/** Returns the directories of the runners SelfHostedAdmin manages. */
export async function listManagedRunners() {
  if (!existsSync(env.RUNNERS_DIR)) return [];
  return (await findRunnerDirectories(env.RUNNERS_DIR)).filter((item) => !isUnlisted(item));
}

/** Returns what an interrupted installation or removal left behind. */
export async function listUnlistedRunners() {
  return (await listDirectories(env.RUNNERS_DIR)).filter(isUnlisted);
}

/** Returns where the records of removed runners are kept. They have the layout of a runner. */
export async function listRemovedRunners() {
  return existsSync(removedRoot()) ? await findRunnerDirectories(removedRoot()) : [];
}

export const hideRunner = (directory: string) => writeFile(join(directory, UNLISTED), "");
export const showRunner = (directory: string) => rm(join(directory, UNLISTED), { force: true });

const counterFile = () => join(env.DATA_DIR, "runner-number.json");
let numbering: Promise<number> = Promise.resolve(0);

/** Returns a number no runner has had. A reused one would mix up the histories of two runners. */
export function takeRunnerNumber() {
  numbering = numbering
    .catch(() => 0)
    .then(async () => {
      const next = ((await readJson(counterFile(), z.number().int())) ?? 0) + 1;
      await writeJson(counterFile(), next);
      return next;
    });
  return numbering;
}

/** Creates the hidden directory of a new runner. */
export async function createRunnerDirectory(id: string) {
  const directory = join(env.RUNNERS_DIR, id);
  await mkdir(env.RUNNERS_DIR, { recursive: true });
  await mkdir(directory);
  await hideRunner(directory);
  return directory;
}

/** Returns when the runner was registered. */
export const readAddedAt = async (directory: string) =>
  (await stat(join(directory, ".runner"))).mtime.toISOString();

/** Returns when an archived runner came and went. */
export async function readRemoval(archive: string) {
  const removal = await readJson(join(archive, REMOVED), RemovedSchema);
  if (!removal) throw new Error(`${archive} does not say when it was removed`);
  return removal;
}

/** Keeps what the job history of a runner is read from, before the runner is deleted. */
export async function archiveRunner(directory: string) {
  if (!existsSync(join(directory, ".runner"))) return;
  const archive = join(removedRoot(), basename(directory));
  await mkdir(join(archive, "_diag"), { recursive: true });
  const diag = join(directory, "_diag");
  if (existsSync(diag)) {
    await cp(diag, join(archive, "_diag"), {
      recursive: true,
      filter: (path) => path === diag || /^Worker_.*\.log$/.test(basename(path)),
    });
  }
  // names the service log, which stays in ~/Library/Logs when the service is removed
  if (existsSync(join(directory, ".service"))) {
    await copyFile(join(directory, ".service"), join(archive, ".service"));
  }
  await writeJson(join(archive, REMOVED), {
    addedAt: await readAddedAt(directory),
    removedAt: new Date().toISOString(),
  });
  // last, because it makes the archive visible
  await copyFile(join(directory, ".runner"), join(archive, ".runner"));
}

export const deleteRunnerDirectory = (directory: string) =>
  rm(directory, { recursive: true, force: true });

/** Drops the records of runners removed more than 30 days ago. */
export async function deleteExpiredArchives(now = Date.now()) {
  for (const archive of await listRemovedRunners()) {
    const { removedAt } = await readRemoval(archive);
    if (Date.parse(removedAt) < now - HISTORY_MS) await deleteRunnerDirectory(archive);
  }
}

/** Returns the runners set up by hand, found through their services and in the home directory. */
export async function listUnmanagedRunners() {
  const agents = join(homedir(), "Library", "LaunchAgents");
  const services = existsSync(agents)
    ? (await readdir(agents)).filter((name) => /^actions\.runner\..+\.plist$/.test(name))
    : [];
  const fromServices = await Promise.all(
    services.map(async (name) => {
      const text = await readFile(join(agents, name), "utf8");
      return text.match(/<key>WorkingDirectory<\/key>\s*<string>([^<]+)<\/string>/)?.[1];
    }),
  );
  const directories = new Set([
    ...fromServices.filter((item) => item !== undefined),
    ...(await findRunnerDirectories(homedir())),
  ]);
  return [...directories]
    .filter((item) => !item.startsWith(`${env.RUNNERS_DIR}/`) && existsSync(join(item, ".runner")))
    .sort();
}

/** Moves a runner set up by hand to where the managed ones are, and returns its new directory. */
export async function moveRunnerIn(directory: string) {
  await mkdir(env.RUNNERS_DIR, { recursive: true });
  let destination = join(env.RUNNERS_DIR, basename(directory));
  if (existsSync(destination)) destination += `-${await takeRunnerNumber()}`;
  // downloaded tools contain their own absolute path, so the next job has to fetch them again
  await rm(join(directory, "_work", "_tool"), { recursive: true, force: true });
  await rename(directory, destination);
  return destination;
}

export const moveRunnerBack = (from: string, to: string) => rename(from, to);

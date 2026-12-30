import { existsSync } from "node:fs";
import {
  copyFile,
  cp,
  mkdir,
  readdir,
  readFile,
  readlink,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import { basename, isAbsolute, join } from "node:path";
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

export const isShown = (directory: string) => !isUnlisted(directory);
export const hideRunner = (directory: string) => writeFile(join(directory, UNLISTED), "");
export const showRunner = (directory: string) => rm(join(directory, UNLISTED), { force: true });

/** Marks a runner GitHub has been told to forget, so that a restart finishes it and no other one. */
const LEAVING = ".selfhostedadmin-leaving";
export const isLeaving = (directory: string) => existsSync(join(directory, LEAVING));
export const markLeaving = (directory: string) => writeFile(join(directory, LEAVING), "");
export const unmarkLeaving = (directory: string) => rm(join(directory, LEAVING), { force: true });

/**
 * Creates the hidden directory of a new runner and returns it with its number: the first from 1
 * that is not in `used` and whose directory name no runner has here or in the records.
 */
export async function createRunnerDirectory(target: string, used: Set<number | null>) {
  await mkdir(env.RUNNERS_DIR, { recursive: true });
  for (let number = 1; ; number++) {
    const id = `${target}-${number}`;
    // its records would be overwritten when the new one is removed
    if (used.has(number) || existsSync(join(removedRoot(), id))) continue;
    const directory = join(env.RUNNERS_DIR, id);
    try {
      await mkdir(directory);
    } catch (error) {
      // runners of another address with the same name, added at the same time
      if ((error as NodeJS.ErrnoException).code === "EEXIST") continue;
      throw error;
    }
    await hideRunner(directory);
    return { directory, number };
  }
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

/** What GitHub last told, so that it is known without it and after a removal. */
const REGISTRATION = ".selfhostedadmin-registration";
const RegistrationSchema = z.object({
  /** Without the labels every runner gets. */
  customLabels: z.array(z.string()),
  /** The runner group of an organization. Null for its default one. */
  runnerGroupId: z.number().int().nullable(),
});
type Registration = z.infer<typeof RegistrationSchema>;

export const readRegistration = (directory: string) =>
  readJson(join(directory, REGISTRATION), RegistrationSchema);

export async function saveRegistration(directory: string, registration: Registration) {
  // a runner deleted in the meantime must not get a directory again
  if (existsSync(directory)) await writeJson(join(directory, REGISTRATION), registration);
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
  if (existsSync(join(directory, REGISTRATION))) {
    await copyFile(join(directory, REGISTRATION), join(archive, REGISTRATION));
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

/** How far taking over a runner has come. Kept in its directory, so that it survives a restart. */
const TAKEOVER = ".selfhostedadmin-takeover";
const TakeoverSchema = z.object({ from: z.string(), wasRunning: z.boolean() });
type Takeover = z.infer<typeof TakeoverSchema>;

export const readTakeover = (directory: string) =>
  readJson(join(directory, TAKEOVER), TakeoverSchema);
export const saveTakeover = (directory: string, takeover: Takeover) =>
  writeJson(join(directory, TAKEOVER), takeover);

/** Finds a runner that was already moved here from `origin` but not started yet. */
export async function findMovedRunner(origin: string) {
  for (const directory of await listManagedRunners()) {
    if ((await readTakeover(directory))?.from === origin) return directory;
  }
  return undefined;
}

/** Moves a runner set up by hand to where the managed ones are, and returns its new directory. */
export async function moveRunnerIn(directory: string) {
  await mkdir(env.RUNNERS_DIR, { recursive: true });
  let destination = join(env.RUNNERS_DIR, basename(directory));
  for (let count = 2; existsSync(destination); count++) {
    destination = join(env.RUNNERS_DIR, `${basename(directory)}-${count}`);
  }
  await rename(directory, destination);
  return destination;
}

export const moveRunnerBack = (from: string, to: string) => rename(from, to);

const toolsOf = (directory: string) => join(directory, "_work", "_tool");
const oldToolsOf = (directory: string) => join(directory, "_work", "_tool-before-move");

/** Repairs what contains the absolute path of the directory a runner was moved from. */
export async function adaptToNewPath(directory: string) {
  // the runner's own updates leave these as links with an absolute target
  for (const name of ["bin", "externals"]) {
    const link = join(directory, name);
    const target = await readlink(link).catch(() => undefined);
    if (!target || !isAbsolute(target)) continue;
    await rm(link);
    await symlink(basename(target), link);
  }
  // downloaded tools do not work from another path, so the next job has to fetch them again
  if (existsSync(toolsOf(directory)) && !existsSync(oldToolsOf(directory)))
    await rename(toolsOf(directory), oldToolsOf(directory));
}

/** Drops what was kept in case the runner had to be moved back. */
export async function finishTakeover(directory: string) {
  await rm(oldToolsOf(directory), { recursive: true, force: true });
  await rm(join(directory, TAKEOVER), { force: true });
}

/** Restores the tools of a runner that is back at its old path. */
export async function undoTakeover(directory: string) {
  if (existsSync(oldToolsOf(directory)) && !existsSync(toolsOf(directory))) {
    await rename(oldToolsOf(directory), toolsOf(directory));
  }
  await rm(join(directory, TAKEOVER), { force: true });
}

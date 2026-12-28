import { dirname, join } from "node:path";
import { runCommand } from "../lib/runCommand";

const root = join(import.meta.dirname, "../../..");
const git = async (...args: string[]) => (await runCommand("git", args, { cwd: root })).trim();
// the running one, because a service has no PATH to find it with
const bun = (...args: string[]) =>
  runCommand(process.execPath, args, {
    cwd: root,
    env: { PATH: `${dirname(process.execPath)}:${process.env.PATH ?? "/usr/bin:/bin"}` },
    timeoutMs: 10 * 60_000,
  });

const toCommit = (line: string) => {
  const [id = "", committedAt = "", ...title] = line.split("\t");
  return { id, committedAt, title: title.join("\t") };
};
const FORMAT = "--format=%h%x09%cI%x09%s";

/** Whether launchd starts this process again when it ends. */
export const isRestartable = () =>
  Boolean(process.env.XPC_SERVICE_NAME && process.env.XPC_SERVICE_NAME !== "0");

export const readCurrentCommit = async () => toCommit(await git("log", "-1", FORMAT));

/** Fetches the main branch and returns the commits that are not installed yet, newest first. */
export async function fetchNewCommits() {
  await git("fetch", "--quiet", "origin", "main");
  const log = await git("log", FORMAT, "HEAD..FETCH_HEAD");
  return log ? log.split("\n").map(toCommit) : [];
}

async function build() {
  await bun("install", "--frozen-lockfile");
  await bun("run", "build");
}

/** Installs the newest main branch. When it cannot be built, the current version stays. */
export async function installUpdate() {
  await git("fetch", "--quiet", "origin", "main");
  const previous = await git("rev-parse", "HEAD");
  // refuses instead of overwriting local commits or changes
  await git("merge", "--ff-only", "FETCH_HEAD");
  try {
    await build();
  } catch (error) {
    await git("reset", "--keep", previous);
    await build();
    throw error;
  }
}

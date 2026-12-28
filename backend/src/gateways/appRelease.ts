import { cp, mkdtemp, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runCommand } from "../lib/runCommand";

const root = join(import.meta.dirname, "../../..");
const dist = join(root, "frontend/dist");
const git = async (...args: string[]) => (await runCommand("git", args, { cwd: root })).trim();
// the running one, because a service has no PATH to find it with
const bun = (cwd: string, ...args: string[]) =>
  runCommand(process.execPath, args, {
    cwd,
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

/** Installs the newest main branch. When it cannot be built, the current version stays. */
export async function installUpdate() {
  await git("fetch", "--quiet", "origin", "main");
  const [previous, next] = [await git("rev-parse", "HEAD"), await git("rev-parse", "FETCH_HEAD")];
  // built apart from the running version, so that an interruption leaves that one whole
  const workspace = await mkdtemp(join(tmpdir(), "selfhostedadmin-"));
  const copy = join(workspace, "source");
  try {
    await git("worktree", "add", "--quiet", "--detach", copy, next);
    await bun(copy, "install", "--frozen-lockfile");
    await bun(copy, "run", "build");
    await rm(`${dist}.new`, { recursive: true, force: true });
    await cp(join(copy, "frontend/dist"), `${dist}.new`, { recursive: true });
    // refuses instead of overwriting local commits or changes
    await git("merge", "--quiet", "--ff-only", next);
    try {
      await bun(root, "install", "--frozen-lockfile");
    } catch (error) {
      await git("reset", "--quiet", "--keep", previous);
      await bun(root, "install", "--frozen-lockfile");
      throw error;
    }
    await rm(dist, { recursive: true, force: true });
    await rename(`${dist}.new`, dist);
  } finally {
    await rm(workspace, { recursive: true, force: true });
    await git("worktree", "prune");
  }
}

import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { copyFile, mkdir, readdir, readFile, rename, rm } from "node:fs/promises";
import { arch, platform, userInfo } from "node:os";
import { basename, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";
import { env } from "../lib/env";
import { CommandError, runCommand } from "../lib/runCommand";
import { findRunnerPackage } from "./gitHub";

async function sha256(path: string) {
  const hash = createHash("sha256");
  await pipeline(createReadStream(path), hash);
  return hash.digest("hex");
}

let downloading: Promise<unknown> = Promise.resolve();

/** Downloads the current runner package unless it is already here, and returns its path. */
export function downloadRunner(gitHubUrl: string, signal: AbortSignal) {
  // one at a time, so that runners added together share one download
  const download = downloading.then(() => {
    signal.throwIfAborted();
    return fetchRunner(gitHubUrl, signal);
  });
  downloading = download.catch(() => {});
  return download;
}

async function fetchRunner(gitHubUrl: string, signal: AbortSignal) {
  const found = await findRunnerPackage(
    gitHubUrl,
    platform() === "darwin" ? "osx" : "linux",
    arch() === "arm64" ? "arm64" : "x64",
  );
  const directory = join(env.DATA_DIR, "downloads");
  const path = join(directory, found.filename);
  if (existsSync(path)) return path;
  await mkdir(directory, { recursive: true });
  const partial = `${path}.${crypto.randomUUID()}.tmp`;
  try {
    const response = await fetch(found.download_url, { signal });
    if (!response.ok || !response.body) {
      throw new CommandError(`Downloading the runner failed: HTTP ${response.status}`);
    }
    await pipeline(
      Readable.fromWeb(response.body as unknown as ReadableStream),
      createWriteStream(partial),
    );
    if (found.sha256_checksum && (await sha256(partial)) !== found.sha256_checksum) {
      throw new CommandError("The downloaded runner does not match its checksum");
    }
    await rename(partial, path);
  } finally {
    await rm(partial, { force: true });
  }
  // only the current version is installed from here on
  for (const name of await readdir(directory)) {
    if (name !== found.filename && !name.endsWith(".tmp")) await rm(join(directory, name));
  }
  return path;
}

export async function extractRunner(archive: string, directory: string) {
  await mkdir(directory, { recursive: true });
  await runCommand("tar", ["xzf", archive, "-C", directory]);
}

/** The PATH of a login shell. A service gets a bare one, which lacks tools such as Homebrew's. */
async function readLoginPath() {
  const shell = userInfo().shell ?? "/bin/sh";
  const marker = "__PATH__";
  const output = await runCommand(
    shell,
    ["-ilc", `echo ${marker}; printenv PATH; echo ${marker}`],
    {
      timeoutMs: 15_000,
    },
  ).catch(() => "");
  // startup files may print something of their own
  return output.split(marker)[1]?.trim();
}

/**
 * Registers the runner in `directory` with GitHub.
 * Jobs get the environment of `peer`, a runner that already serves the same jobs, when there is one.
 */
export async function configureRunner(
  directory: string,
  options: {
    gitHubUrl: string;
    token: string;
    name: string;
    labels: string[];
    /** Null for the default one. */
    runnerGroup: string | null;
    peer: string | undefined;
  },
) {
  const peerFile = (name: string) => {
    const path = options.peer && join(options.peer, name);
    return path && existsSync(path) ? path : undefined;
  };
  const peerPath = peerFile(".path");
  const path = peerPath ? (await readFile(peerPath, "utf8")).trim() : await readLoginPath();
  const peerEnvironment = peerFile(".env");
  if (peerEnvironment) await copyFile(peerEnvironment, join(directory, ".env"));
  await runCommand(
    "./config.sh",
    [
      "--unattended",
      "--url",
      options.gitHubUrl,
      "--name",
      options.name,
      ...(options.labels.length > 0 ? ["--labels", options.labels.join(",")] : []),
      ...(options.runnerGroup ? ["--runnergroup", options.runnerGroup] : []),
    ],
    {
      cwd: directory,
      // not an argument, because every user of the machine can list those
      env: { ...(path ? { PATH: path } : {}), ACTIONS_RUNNER_INPUT_TOKEN: options.token },
    },
  );
}

const service = (directory: string, command: string) =>
  runCommand("./svc.sh", [command], { cwd: directory });

export const isServiceInstalled = (directory: string) => existsSync(join(directory, ".service"));

export async function installService(directory: string) {
  if (!isServiceInstalled(directory)) await service(directory, "install");
}

/** Decides whether launchd starts the service at login. `svc.sh stop` alone lasts until then only. */
async function setStartsAtLogin(directory: string, starts: boolean) {
  if (platform() !== "darwin") return;
  const label = basename((await readFile(join(directory, ".service"), "utf8")).trim(), ".plist");
  await runCommand("launchctl", [starts ? "enable" : "disable", `gui/${userInfo().uid}/${label}`]);
}

export async function startService(directory: string) {
  await installService(directory);
  // a disabled service cannot be loaded
  await setStartsAtLogin(directory, true);
  await service(directory, "start");
}

export async function stopService(directory: string) {
  await service(directory, "stop");
  await setStartsAtLogin(directory, false);
}

/** Stops the service and removes it from the machine. */
export async function uninstallService(directory: string) {
  if (isServiceInstalled(directory)) await service(directory, "uninstall");
}

import { execFile } from "node:child_process";
import { homedir, userInfo } from "node:os";

/** A program ended with an error. The message holds the end of what it printed. */
export class CommandError extends Error {}

/** Runs a program with a minimal environment and returns what it printed. */
export function runCommand(
  file: string,
  args: string[],
  options: { cwd?: string; env?: Record<string, string>; timeoutMs?: number } = {},
) {
  return new Promise<string>((resolve, reject) => {
    execFile(
      file,
      args,
      {
        cwd: options.cwd,
        env: {
          HOME: homedir(),
          USER: userInfo().username,
          PATH: process.env.PATH ?? "/usr/bin:/bin:/usr/sbin:/sbin",
          LANG: process.env.LANG ?? "en_US.UTF-8",
          ...options.env,
        },
        timeout: options.timeoutMs ?? 5 * 60_000,
        maxBuffer: 64 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        if (!error) return resolve(stdout);
        const printed = `${stdout}\n${stderr}`.trim().split("\n").slice(-5).join("\n");
        reject(new CommandError(printed || error.message));
      },
    );
  });
}

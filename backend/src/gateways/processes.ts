import { execFile } from "node:child_process";
import { promisify } from "node:util";

/** Returns the full command line of every process on this machine. */
export async function listCommandLines() {
  const { stdout } = await promisify(execFile)("ps", ["-axww", "-o", "command="], {
    maxBuffer: 16 * 1024 * 1024,
  });
  return stdout.split("\n");
}

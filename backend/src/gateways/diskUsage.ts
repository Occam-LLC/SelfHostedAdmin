import { execFile } from "node:child_process";

/** Returns the bytes each path takes on disk. Paths that cannot be measured are left out. */
export async function measureDiskUsage(paths: string[]) {
  const sizes = new Map<string, number>();
  if (paths.length === 0) return sizes;
  const stdout = await new Promise<string>((resolve, reject) => {
    execFile("du", ["-sk", ...paths], { maxBuffer: 16 * 1024 * 1024 }, (error, output) => {
      // du exits with 1 when a running job deletes files under it, and still prints the totals
      if (error && error.code !== 1) reject(error);
      else resolve(output);
    });
  });
  for (const [, kilobytes, path] of stdout.matchAll(/^(\d+)\s+(.+)$/gm)) {
    if (path) sizes.set(path, Number(kilobytes) * 1024);
  }
  return sizes;
}

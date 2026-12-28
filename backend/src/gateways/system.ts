import { execFile } from "node:child_process";
import { readFile, statfs } from "node:fs/promises";
import { cpus, homedir, hostname, loadavg, platform, totalmem, uptime } from "node:os";
import { promisify } from "node:util";

/** Memory that cannot be handed to a new process without swapping. */
async function readUsedMemory() {
  if (platform() !== "darwin") {
    const info = await readFile("/proc/meminfo", "utf8");
    return totalmem() - Number(info.match(/MemAvailable:\s+(\d+)/)?.[1]) * 1024;
  }
  // os.freemem() counts only unused pages, which macOS keeps close to zero
  const { stdout } = await promisify(execFile)("vm_stat");
  const pageSize = Number(stdout.match(/page size of (\d+)/)?.[1]);
  const pages = (label: string) => Number(stdout.match(new RegExp(`${label}:\\s+(\\d+)`))?.[1]);
  return (
    pageSize *
    (pages("Pages active") + pages("Pages wired down") + pages("Pages occupied by compressor"))
  );
}

/** Reads the current load of this machine. */
export async function readSystem() {
  const disk = await statfs(homedir());
  return {
    hostname: hostname(),
    cpuCount: cpus().length,
    loadAverage: loadavg()[0] ?? 0,
    memoryUsedBytes: await readUsedMemory(),
    memoryTotalBytes: totalmem(),
    diskUsedBytes: (disk.blocks - disk.bavail) * disk.bsize,
    diskTotalBytes: disk.blocks * disk.bsize,
    uptimeSeconds: uptime(),
  };
}

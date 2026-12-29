import { basename } from "node:path";
import { measureDiskUsage } from "../../gateways/diskUsage";
import { findWorkDirectories } from "../../repositories/runnerFiles";
import { StorageItem, StorageKind } from "../../schemas/storage";

const kinds: Record<string, StorageKind> = {
  _tool: StorageKind.Tools,
  _actions: StorageKind.Actions,
};

/** Measures what is in the work folder of one directory. */
export async function measureStorage(directory: string) {
  const paths = await findWorkDirectories(directory);
  const sizes = await measureDiskUsage(paths);
  const items: Omit<StorageItem, "runnerId">[] = [];
  let otherBytes = 0;

  for (const [path, sizeBytes] of sizes) {
    const name = basename(path);
    const kind = kinds[name];
    if (kind) items.push({ kind, name: null, sizeBytes });
    // the runner's own folders start with an underscore, the rest are named after repositories
    else if (name.startsWith("_")) otherBytes += sizeBytes;
    else items.push({ kind: StorageKind.Workspace, name, sizeBytes });
  }
  if (otherBytes > 0) {
    items.push({ kind: StorageKind.Other, name: null, sizeBytes: otherBytes });
  }
  return items;
}

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { env } from "../lib/env";
import { CacheLookupSchema } from "../schemas/cache";

const KEEP_MS = 30 * 24 * 60 * 60 * 1000;

const CacheRecordSchema = z.object({
  recordedAt: z.number(),
  /** Timestamp of the newest log line taken in, so that reading a log again adds nothing. */
  seenUntil: z.string(),
  lookups: z.array(CacheLookupSchema),
});
export type CacheRecord = z.infer<typeof CacheRecordSchema>;

const file = () => join(env.DATA_DIR, "caches.json");

async function load() {
  try {
    const text = await readFile(file(), "utf8");
    return new Map(Object.entries(z.record(z.string(), CacheRecordSchema).parse(JSON.parse(text))));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error("starting without the recorded caches:", error);
    }
    return new Map<string, CacheRecord>();
  }
}

let loading: ReturnType<typeof load> | undefined;
const records = () => (loading ??= load());
let saving = Promise.resolve();

/** Returns the caches a job looked up, or undefined when its log was never seen. */
export async function findCacheRecord(jobRecordId: string) {
  return (await records()).get(jobRecordId);
}

/** Stores the caches of one job and drops the jobs that have left the history. */
export async function saveCacheRecord(jobRecordId: string, record: CacheRecord) {
  const all = await records();
  all.set(jobRecordId, record);
  for (const [id, { recordedAt }] of all) {
    if (recordedAt < Date.now() - KEEP_MS) all.delete(id);
  }
  // one write at a time, and a rename so that a crash cannot leave half a file
  const write = saving.then(async () => {
    await mkdir(env.DATA_DIR, { recursive: true });
    await writeFile(`${file()}.tmp`, JSON.stringify(Object.fromEntries(all)));
    await rename(`${file()}.tmp`, file());
  });
  saving = write.catch(() => {});
  await write;
}

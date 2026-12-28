import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const job = "11111111-1111-1111-1111-111111111111";
const nextJob = "22222222-2222-2222-2222-222222222222";

let root: string;
let directory: string;

const page = (id: string) => join(directory, "_diag", "pages", `timeline_${id}_1.log`);
const startJob = (time: string, id: string) =>
  writeFile(join(directory, "_diag", `Worker_${time}-utc.log`), `[INFO JobRunner] Job ID ${id}\n`);

/** Loads the modules afresh, as a restarted server would. */
async function start() {
  vi.resetModules();
  const { recordCaches } = await import("../../../src/services/caches/recordCaches");
  const { findCacheRecord } = await import("../../../src/repositories/cacheRecords");
  const lookups = async (id: string) => (await findCacheRecord(id))?.lookups;
  return { recorder: recordCaches(directory), lookups };
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "caches-"));
  directory = join(root, "runner");
  await mkdir(join(directory, "_diag", "pages"), { recursive: true });
  vi.stubEnv("DATA_DIR", join(root, "data"));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true });
});

describe("recordCaches", () => {
  it("keeps a job's caches after its log is deleted and the server restarts", async () => {
    await startJob("20260101-000000", job);
    await writeFile(
      page(job),
      "2026-01-01T00:00:01.0Z Cache hit for: a\n2026-01-01T00:00:02.0Z Cache hit",
    );
    const first = await start();
    await first.recorder.read();
    await appendFile(page(job), " for: b\n");
    await first.recorder.read();
    await first.recorder.close();

    // the log is still there when the server comes back, so it is read a second time
    const second = await start();
    await second.recorder.read();
    await rm(page(job));
    await second.recorder.close();

    expect(await second.lookups(job)).toEqual([
      { key: "a", outcome: "HIT" },
      { key: "b", outcome: "HIT" },
    ]);
  });

  it("credits the last lines of a job to it, and tells no caches from an unseen job", async () => {
    await startJob("20260101-000000", job);
    await writeFile(page(job), "2026-01-01T00:00:01.0Z hello\n");
    const { recorder, lookups } = await start();
    await recorder.read();
    expect(await lookups(job)).toEqual([]);

    await appendFile(page(job), "2026-01-01T00:00:02.0Z Cache hit for: late\n");
    await startJob("20260101-000100", nextJob);
    await recorder.read();
    await recorder.close();

    expect(await lookups(job)).toEqual([{ key: "late", outcome: "HIT" }]);
    expect(await lookups(nextJob)).toBeUndefined();
  });

  it("starts over when the recorded file is damaged", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await mkdir(join(root, "data"));
    await writeFile(join(root, "data", "caches.json"), "{");
    await startJob("20260101-000000", job);
    await writeFile(page(job), "2026-01-01T00:00:01.0Z Cache hit for: a\n");
    const { recorder } = await start();
    await recorder.read();
    await recorder.close();

    expect(await readFile(join(root, "data", "caches.json"), "utf8")).toContain(job);
  });
});

describe("watchCaches", () => {
  it("records the other runners when one cannot be read", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await writeFile(join(directory, ".runner"), "{}");
    await startJob("20260101-000000", job);
    await writeFile(page(job), "2026-01-01T00:00:01.0Z Cache hit for: a\n");
    // a file where a directory belongs
    await mkdir(join(root, "broken"));
    await writeFile(join(root, "broken", ".runner"), "{}");
    await writeFile(join(root, "broken", "_diag"), "");

    const { lookups } = await start();
    const { watchCaches } = await import("../../../src/services/caches/watchCaches");
    const controller = new AbortController();
    const watching = watchCaches(root, controller.signal);
    await vi.waitFor(async () => expect(await lookups(job)).toHaveLength(1));
    controller.abort();
    await watching;

    expect(logged).toHaveBeenCalledWith(expect.stringContaining("broken"));
  });
});

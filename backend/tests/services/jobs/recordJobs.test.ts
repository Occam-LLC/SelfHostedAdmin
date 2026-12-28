import {
  appendFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  truncate,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const processes = vi.hoisted(() => vi.fn(async (): Promise<string[]> => []));
vi.mock("../../../src/gateways/processes", () => ({ listCommandLines: processes }));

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
  const { recordJobs } = await import("../../../src/services/jobs/recordJobs");
  const { findCacheRecord } = await import("../../../src/repositories/cacheRecords");
  const lookups = async (id: string) => (await findCacheRecord(id))?.lookups;
  const { findSavedLogPages, pruneLogs, readSavedLogState } =
    await import("../../../src/repositories/jobLogs");
  const savedLog = async (id: string) => {
    const pages = await findSavedLogPages(id);
    return (await Promise.all(pages.map((path) => readFile(path, "utf8")))).join("");
  };
  return { recorder: recordJobs(directory), lookups, savedLog, pruneLogs, readSavedLogState };
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "caches-"));
  directory = join(root, "runner");
  await mkdir(join(directory, "_diag", "pages"), { recursive: true });
  vi.stubEnv("RUNNERS_DIR", root);
  vi.stubEnv("DATA_DIR", join(root, "data"));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true });
});

describe("recordJobs", () => {
  it("keeps a job's log and caches after its log is deleted and the server restarts", async () => {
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
    expect(await second.savedLog(job)).toBe(
      "2026-01-01T00:00:01.0Z Cache hit for: a\n2026-01-01T00:00:02.0Z Cache hit for: b\n",
    );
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

  it("joins the pages of a long log in order", async () => {
    await startJob("20260101-000000", job);
    for (const number of [1, 2, 10]) {
      await writeFile(page(job).replace("_1.log", `_${number}.log`), `${number}\n`);
    }
    const { recorder, savedLog } = await start();
    await recorder.read();
    await recorder.close();

    expect(await savedLog(job)).toBe("1\n2\n10\n");
  });

  it("knows whether a log was read to its end", async () => {
    await startJob("20260101-000000", job);
    await writeFile(page(job), "one\n");
    const first = await start();
    await first.recorder.read();
    expect(await first.readSavedLogState(job)).toMatchObject({ hasGap: false, reachesEnd: false });
    await first.recorder.close();

    // the job ended while the server was down, and the next one starts
    await rm(page(job));
    const second = await start();
    await second.recorder.read();
    await startJob("20260101-000100", nextJob);
    await writeFile(page(nextJob), "two\n");
    await second.recorder.read();
    expect(await second.readSavedLogState(job)).toMatchObject({ reachesEnd: false });

    // the runner deletes the log when the job ends
    await appendFile(page(nextJob), "last\n");
    await second.recorder.read();
    await rm(page(nextJob));
    await second.recorder.read();
    await second.recorder.close();
    expect(await second.readSavedLogState(nextJob)).toMatchObject({
      hasGap: false,
      reachesEnd: true,
    });
    expect(await second.savedLog(nextJob)).toBe("two\nlast\n");
  });

  it("takes a log for complete when the runner leaves it behind", async () => {
    await startJob("20260101-000000", job);
    await writeFile(page(job), "one\n");
    const { recorder, readSavedLogState } = await start();
    const read = async (times: number) => {
      for (let count = 0; count < times; count++) await recorder.read();
    };
    processes.mockResolvedValue([`${join(directory, "bin", "Runner.Worker")} spawnclient`]);
    await read(50);
    expect(await readSavedLogState(job)).toMatchObject({ reachesEnd: false });

    processes.mockResolvedValue([]);
    await read(20);
    await recorder.close();
    expect(await readSavedLogState(job)).toMatchObject({ hasGap: false, reachesEnd: true });
  });

  it("does not take a log for complete when its newest page was cut off", async () => {
    const secondPage = page(job).replace("_1.log", "_2.log");
    await startJob("20260101-000000", job);
    // the upload of the first page failed, so the runner keeps it
    await writeFile(page(job), "one\n");
    await writeFile(secondPage, "tw");
    const first = await start();
    await first.recorder.read();
    await first.recorder.close();

    await rm(secondPage);
    const second = await start();
    await second.recorder.read();
    await startJob("20260101-000100", nextJob);
    await second.recorder.read();
    await second.recorder.close();
    expect(await second.readSavedLogState(job)).toMatchObject({ reachesEnd: false });
  });

  it("notices that the end of a page was written while the server was down", async () => {
    const secondPage = page(job).replace("_1.log", "_2.log");
    await startJob("20260101-000000", job);
    await writeFile(page(job), "one\n");
    const first = await start();
    await first.recorder.read();
    await first.recorder.close();

    await rm(page(job));
    await writeFile(secondPage, "two\n");
    const second = await start();
    await second.recorder.read();
    await second.recorder.close();

    expect(await second.readSavedLogState(job)).toMatchObject({ hasGap: true });
  });

  it("deletes logs older than 30 days, and beyond 1 GB all but those being recorded", async () => {
    const save = async (id: string, bytes: number, minutesAgo: number) => {
      const path = join(root, "data", "logs", id, "1.log");
      await mkdir(join(path, ".."), { recursive: true });
      await writeFile(path, "");
      // sparse, so it takes no space
      await truncate(path, bytes);
      const time = new Date(Date.now() - minutesAgo * 60_000);
      await utimes(path, time, time);
    };
    await save("new", 1024 ** 3, 0);
    await save("quiet", 1, 5);
    await save("finished", 1, 5);
    await save("old", 1, 31 * 24 * 60);
    const { pruneLogs } = await start();
    await pruneLogs(new Set(["quiet"]));

    expect((await readdir(join(root, "data", "logs"))).sort()).toEqual(["new", "quiet"]);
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

describe("watchJobs", () => {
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
    const { watchJobs } = await import("../../../src/services/jobs/watchJobs");
    const controller = new AbortController();
    const watching = watchJobs(controller.signal);
    await vi.waitFor(async () => expect(await lookups(job)).toHaveLength(1));
    controller.abort();
    await watching;

    expect(logged).toHaveBeenCalledWith(expect.stringContaining("broken"));
  });
});

import { appendFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { followJobLog } from "../../../src/services/runners/followJobLog";

const first = "11111111-1111-1111-1111-111111111111";
const second = "22222222-2222-2222-2222-222222222222";

let directory: string;
let log: ReturnType<typeof followJobLog>;

const page = (job: string, number: number) =>
  join(directory, "_diag", "pages", `timeline_${job}_${number}.log`);

const startJob = (time: string, job: string) =>
  writeFile(join(directory, "_diag", `Worker_${time}-utc.log`), `[INFO JobRunner] Job ID ${job}\n`);

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "tail-"));
  await mkdir(join(directory, "_diag", "pages"), { recursive: true });
  log = followJobLog(directory);
});

afterEach(async () => {
  await log.close();
  await rm(directory, { recursive: true });
});

describe("followJobLog", () => {
  it("returns nothing before any job has run", async () => {
    expect(await log.read()).toEqual({
      previousText: "",
      previousPage: undefined,
      jobRecordId: undefined,
      text: "",
    });
  });

  it("returns only what was appended, across pages in numeric order", async () => {
    await startJob("20260101-000000", first);
    await writeFile(page(first, 2), "two\n");
    await writeFile(page(first, 10), "ten\n");

    expect(await log.read()).toMatchObject({ jobRecordId: first, text: "two\nten\n" });
    await appendFile(page(first, 10), "more\n");
    expect(await log.read()).toMatchObject({ jobRecordId: undefined, text: "more\n" });
  });

  it("still reads the last lines of a page the runner has deleted", async () => {
    await startJob("20260101-000000", first);
    await writeFile(page(first, 1), "a\n");
    await log.read();
    await appendFile(page(first, 1), "b\n");
    await rm(page(first, 1));

    expect(await log.read()).toMatchObject({ text: "b\n" });
  });

  it("keeps a multi-byte character that was written in two parts", async () => {
    const bytes = Buffer.from("あ");
    await startJob("20260101-000000", first);
    await writeFile(page(first, 1), bytes.subarray(0, 1));
    const before = await log.read();
    await appendFile(page(first, 1), bytes.subarray(1));

    expect(before.text + (await log.read()).text).toBe("あ");
  });

  it("switches to the next job after flushing the previous one", async () => {
    await startJob("20260101-000000", first);
    await writeFile(page(first, 1), "a\n");
    await log.read();
    await appendFile(page(first, 1), "end\n");
    await startJob("20260101-000100", second);
    await writeFile(page(second, 1), "next\n");

    expect(await log.read()).toEqual({
      previousText: "end\n",
      previousPage: expect.stringContaining("_1.log"),
      jobRecordId: second,
      text: "next\n",
    });
  });
});

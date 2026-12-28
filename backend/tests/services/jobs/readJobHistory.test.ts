import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const guid = (digit: number) => "00000000-0000-0000-0000-000000000000".replaceAll("0", `${digit}`);
const FULL = 8 * 1024 * 1024;

let home: string;
let runner: string;

const workerLog = (time: string, text: string) =>
  writeFile(join(runner, "_diag", `Worker_20260101-${time}-utc.log`), text);
const jobText = (name: string, digit: number) => `[INFO JobRunner] Job ID ${guid(digit)}
"jobDisplayName": "${name}"
{ "k": "repository", "v": "owner/repo" }
{ "k": "run_id", "v": "7" }
{ "k": "workflow", "v": "CI" }
{ "k": "check_run_id", "v": 8.0 }
`;
const step = (name: string) =>
  `[2026-01-01 00:00:09Z INFO StepsRunner] Processing step: DisplayName='${name}'\n`;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "jobs-"));
  runner = join(home, "runner");
  await mkdir(join(runner, "_diag"), { recursive: true });
  await mkdir(join(home, "Library", "Logs", "svc"), { recursive: true });
  await writeFile(join(runner, ".service"), join(home, "Library", "LaunchAgents", "svc.plist"));
  vi.stubEnv("DATA_DIR", join(home, "data"));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(home, { recursive: true });
});

it("gives short jobs that follow each other their own worker log", async () => {
  const { readJobHistory } = await import("../../../src/services/jobs/readJobHistory");
  await writeFile(
    join(home, "Library", "Logs", "svc", "stdout.log"),
    `2026-01-01 00:00:00Z: Running job: lint
2026-01-01 00:00:05Z: Job lint completed with result: Succeeded
2026-01-01 00:00:08Z: Running job: test
2026-01-01 00:00:11Z: Job test completed with result: Succeeded
2026-01-01 00:00:14Z: Running job: test
2026-01-01 00:00:20Z: Job test completed with result: Failed
`,
  );
  await workerLog("000001", jobText("lint", 1));
  await workerLog("000009", jobText("test", 2));
  await workerLog("000015", jobText("test", 3));

  const jobs = await readJobHistory(runner, 0, false);
  expect(jobs.map((job) => job.id)).toEqual([guid(1), guid(2), guid(3)]);
});

it("does not give a job without a worker log the one of the job before", async () => {
  const { readJobHistory } = await import("../../../src/services/jobs/readJobHistory");
  await writeFile(
    join(home, "Library", "Logs", "svc", "stdout.log"),
    `2026-01-01 00:00:00Z: Running job: test
2026-01-01 00:00:05Z: Job test completed with result: Succeeded
2026-01-01 00:00:08Z: Running job: test
`,
  );
  await workerLog("000001", jobText("test", 6));

  const jobs = await readJobHistory(runner, 0, true);
  expect(jobs.map((job) => job.id)).toEqual([guid(6), null]);
});

it("tells a new job from the continuation of a log that was full when its job ended", async () => {
  const { readJobDetail } = await import("../../../src/services/jobs/readJobDetail");
  await workerLog("000001", jobText("long", 7) + step("One") + "x".repeat(FULL) + "\n");
  await workerLog("001000", jobText("next", 8) + step("Two"));

  const steps = async (digit: number) =>
    (await readJobDetail(runner, guid(digit), []))?.steps.map(({ name }) => name);
  expect(await steps(7)).toEqual(["One"]);
  expect(await steps(8)).toEqual(["Two"]);
});

it("reads on in the file that continues a full worker log", async () => {
  const { readJobDetail } = await import("../../../src/services/jobs/readJobDetail");
  await workerLog("000001", jobText("long", 4) + step("One") + "x".repeat(FULL) + "\n");
  await workerLog("001000", step("Two"));
  await workerLog("002000", jobText("next", 5) + step("Other"));

  const job = await readJobDetail(runner, guid(4), []);
  expect(job?.steps.map(({ name }) => name)).toEqual(["One", "Two"]);
});

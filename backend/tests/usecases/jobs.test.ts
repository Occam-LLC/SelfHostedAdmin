import { appendFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const commandLines = vi.hoisted(() => vi.fn(async (): Promise<string[]> => []));
vi.mock("../../src/gateways/processes", () => ({ listCommandLines: commandLines }));

const jobRecordId = "11111111-1111-1111-1111-111111111111";
let home: string;

const stamp = (date: Date) => `${date.toISOString().slice(0, 19).replace("T", " ")}Z`;

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "history-"));
  const runner = join(home, "runner");
  const logs = join(home, "Library", "Logs", "svc");
  await mkdir(join(runner, "_diag"), { recursive: true });
  await mkdir(logs, { recursive: true });
  await writeFile(
    join(runner, ".runner"),
    JSON.stringify({ agentId: 1, agentName: "mac-7", gitHubUrl: "https://github.com/owner/repo" }),
  );
  await writeFile(
    join(runner, ".selfhostedadmin-registration"),
    JSON.stringify({ customLabels: ["ios"], runnerGroupId: null }),
  );
  await writeFile(join(runner, ".service"), join(home, "Library", "LaunchAgents", "svc.plist"));

  const startedAt = new Date(Math.floor((Date.now() - 60_000) / 1000) * 1000);
  const old = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
  await writeFile(
    join(logs, "stdout.log"),
    `${stamp(old)}: Running job: ancient\n${stamp(startedAt)}: Running job: build\n`,
  );
  const name = startedAt.toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-");
  await writeFile(
    join(runner, "_diag", `Worker_${name}-utc.log`),
    `[INFO JobRunner] Job ID ${jobRecordId}
"jobDisplayName": "build"
{ "k": "repository", "v": "owner/repo" }
{ "k": "run_id", "v": "7" }
{ "k": "workflow", "v": "CI" }
{ "k": "check_run_id", "v": 8.0 }
[2026-01-02 03:04:05Z INFO StepsRunner] Processing step: DisplayName='Test'
`,
  );
  const lookups = [{ key: "npm-1", outcome: "HIT" }];
  await mkdir(join(home, ".data"));
  await writeFile(
    join(home, ".data", "caches.json"),
    JSON.stringify({ [jobRecordId]: { recordedAt: Date.now(), seenUntil: "", lookups } }),
  );
  const log = join(home, ".data", "logs", jobRecordId);
  await mkdir(log, { recursive: true });
  await writeFile(join(log, "1.log"), "\uFEFFone\n");
  await writeFile(join(log, "2.log"), "\uFEFFtwo\n");
  vi.stubEnv("RUNNERS_DIR", home);
  vi.stubEnv("DATA_DIR", join(home, ".data"));
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(home, { recursive: true });
});

describe("GET /api/jobs", () => {
  it("returns recent jobs with their workflow and caches, and no job as running without a worker", async () => {
    const { api } = await import("../../src/routes");
    const body = (await (await api.request("/api/jobs")).json()) as { jobs: object[] };

    expect(body.jobs).toMatchObject([
      {
        id: jobRecordId,
        name: "build",
        result: "UNKNOWN",
        workflow: "CI",
        jobUrl: "https://github.com/owner/repo/actions/runs/7/job/8",
        caches: [{ key: "npm-1", outcome: "HIT" }],
      },
    ]);
    expect(body.jobs).toHaveLength(1);
  });
});

describe("GET /api/jobs/{jobId}", () => {
  it("returns the steps of a finished job, with the one it was cut off in as unknown", async () => {
    const { api } = await import("../../src/routes");
    const response = await api.request(`/api/jobs/${jobRecordId}`);

    expect(await response.json()).toMatchObject({
      runnerId: "repo",
      instance: { name: "mac-7", number: 7 },
      result: "UNKNOWN",
      steps: [{ name: "Test", result: "UNKNOWN", completedAt: null }],
      caches: [{ key: "npm-1", outcome: "HIT" }],
      hasLog: true,
    });
  });

  it.each([
    ["/22222222-2222-2222-2222-222222222222", 404],
    ["/22222222-2222-2222-2222-222222222222/log", 404],
    ["/..%2F..%2Fsecret/log", 400],
  ])("answers %s with %i", async (path, status) => {
    const { api } = await import("../../src/routes");

    expect((await api.request(`/api/jobs${path}`)).status).toBe(status);
  });

  it("returns the whole log as plain text", async () => {
    const { api } = await import("../../src/routes");
    const response = await api.request(`/api/jobs/${jobRecordId}/log`);

    expect(response.headers.get("content-type")).toContain("text/plain");
    expect(await response.text()).toBe("one\ntwo\n");
  });

  it("streams the log and what is added while the job runs, then ends", async () => {
    const { api } = await import("../../src/routes");
    const bin = join(home, "runner", "bin");
    commandLines.mockResolvedValue([
      `${bin}/Runner.Listener run`,
      `${bin}/Runner.Worker spawnclient`,
    ]);
    const job = (await (await api.request(`/api/jobs/${jobRecordId}`)).json()) as object;
    expect(job).toMatchObject({ result: "RUNNING", logIncomplete: true });

    const response = await api.request(`/api/jobs/${jobRecordId}/log/stream`);
    const reader = response.body!.getReader();
    let text = "";
    const readUntil = async (part: string) => {
      while (!text.includes(part)) text += new TextDecoder().decode((await reader.read()).value);
    };
    await readUntil("two");
    await appendFile(join(home, ".data", "logs", jobRecordId, "2.log"), "three\n");
    await readUntil("three");
    commandLines.mockResolvedValue([]);
    await readUntil("event: end");

    expect(text).toContain("event: start");
    expect(text.match(/two/g)).toHaveLength(1);
    expect((await reader.read()).done).toBe(true);
  }, 10_000);
});

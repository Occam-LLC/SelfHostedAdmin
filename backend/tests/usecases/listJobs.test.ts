import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../../src/gateways/processes", () => ({ listCommandLines: async () => [] }));

const jobRecordId = "11111111-1111-1111-1111-111111111111";
let home: string;

const stamp = (date: Date) => `${date.toISOString().slice(0, 19).replace("T", " ")}Z`;

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "history-"));
  const runner = join(home, "runner");
  const logs = join(home, "Library", "Logs", "svc");
  await mkdir(join(runner, "_diag"), { recursive: true });
  await mkdir(logs, { recursive: true });
  await writeFile(join(runner, ".runner"), "{}");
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
{ "k": "check_run_id", "v": 8.0 }`,
  );
  const lookups = [{ key: "npm-1", outcome: "HIT" }];
  await mkdir(join(home, ".data"));
  await writeFile(
    join(home, ".data", "caches.json"),
    JSON.stringify({ [jobRecordId]: { recordedAt: Date.now(), seenUntil: "", lookups } }),
  );
  vi.stubEnv("RUNNERS_ROOT", home);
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
        name: "build",
        result: "UNKNOWN",
        workflow: "CI",
        runUrl: "https://github.com/owner/repo/actions/runs/7",
        caches: [{ key: "npm-1", outcome: "HIT" }],
      },
    ]);
    expect(body.jobs).toHaveLength(1);
  });
});

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { workerLog, workerLogName } from "../services/runners/workerLog";

const commandLines = vi.hoisted((): string[] => []);
vi.mock("../../src/gateways/processes", () => ({ listCommandLines: async () => commandLines }));

let root: string;

async function install(name: string, log?: string) {
  const directory = join(root, name);
  await mkdir(join(directory, "_diag"), { recursive: true });
  const config = { agentId: 1, agentName: name, gitHubUrl: "https://github.com/owner/repo" };
  await writeFile(join(directory, ".runner"), `\uFEFF${JSON.stringify(config)}`);
  if (log) await writeFile(join(directory, "_diag", workerLogName), log);
  return directory;
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "runners-"));
  const busy = await install("busy", workerLog);
  await install("stopped", workerLog);
  const starting = await install("starting");
  await mkdir(join(root, "not-a-runner"));
  commandLines.push(`${busy}/bin/Runner.Worker x`, `${starting}/bin/Runner.Worker x`);
  vi.stubEnv("RUNNERS_ROOT", root);
  vi.stubEnv("DATA_DIR", join(root, ".data"));
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true });
});

describe("GET /api/runners", () => {
  it("reports a current job only for busy runners whose log can be read", async () => {
    const { api } = await import("../../src/routes");
    const response = await api.request("/api/runners");
    const body = (await response.json()) as { runners: object[] };

    expect(body.runners).toMatchObject([
      { name: "busy", status: "BUSY", currentJob: { jobId: 200, steps: [], caches: null } },
      { name: "starting", status: "BUSY", currentJob: null },
      { name: "stopped", status: "STOPPED", currentJob: null },
    ]);
  });
});

describe("GET /api/runners/{runnerId}/log", () => {
  it("does not read outside the known runners", async () => {
    const { api } = await import("../../src/routes");

    expect((await api.request("/api/runners/not-a-runner/log")).status).toBe(404);
  });

  it("starts streaming with the job of the runner", async () => {
    const { api } = await import("../../src/routes");
    const response = await api.request("/api/runners/busy/log");
    const reader = response.body?.getReader();
    const chunk = await reader?.read();
    await reader?.cancel();

    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(new TextDecoder().decode(chunk?.value)).toContain("event:");
  });
});

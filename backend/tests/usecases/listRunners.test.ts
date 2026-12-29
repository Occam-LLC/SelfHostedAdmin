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
  await writeFile(
    join(directory, ".selfhostedadmin-registration"),
    JSON.stringify({ customLabels: [], runnerGroupId: null }),
  );
  return directory;
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "runners-"));
  const busy = await install("busy", workerLog);
  await install("stopped", workerLog);
  const starting = await install("starting");
  await mkdir(join(root, "not-a-runner"));
  commandLines.push(`${busy}/bin/Runner.Worker x`, `${starting}/bin/Runner.Worker x`);
  vi.stubEnv("RUNNERS_DIR", root);
  vi.stubEnv("DATA_DIR", join(root, ".data"));
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true });
});

describe("GET /api/runners", () => {
  it("reports a current job only for what is busy whose log can be read", async () => {
    const { api } = await import("../../src/routes");
    const response = await api.request("/api/runners");
    const body = (await response.json()) as { runners: object[] };

    expect(body.runners).toMatchObject([
      {
        id: "self-hosted",
        parallelism: 3,
        instances: [
          { name: "busy", status: "BUSY", currentJob: { jobId: 200 } },
          { name: "starting", status: "BUSY", currentJob: null },
          { name: "stopped", status: "STOPPED", currentJob: null },
        ],
      },
    ]);
  });
});

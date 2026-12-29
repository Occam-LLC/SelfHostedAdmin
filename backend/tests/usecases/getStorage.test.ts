import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const measure = vi.hoisted(() => vi.fn());
vi.mock("../../src/gateways/diskUsage", () => ({ measureDiskUsage: measure }));

let root: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "storage-"));
  const config = { agentId: 1, agentName: "a", gitHubUrl: "https://github.com/owner/repo" };
  for (const name of ["_tool", "_actions", "_temp", "_PipelineMapping", "repo"]) {
    await mkdir(join(root, "a", "work", name), { recursive: true });
  }
  // the second one of the same runner has the same repository
  await mkdir(join(root, "b", "work", "repo"), { recursive: true });
  await mkdir(join(root, "never-ran"));
  await writeFile(join(root, "a", ".runner"), JSON.stringify({ ...config, workFolder: "work" }));
  await writeFile(join(root, "never-ran", ".runner"), JSON.stringify(config));
  await writeFile(join(root, "b", ".runner"), JSON.stringify({ ...config, workFolder: "work" }));
  for (const [name, customLabels] of Object.entries({ a: ["a"], b: ["a"], "never-ran": ["x"] })) {
    await writeFile(
      join(root, name, ".selfhostedadmin-registration"),
      JSON.stringify({ customLabels, runnerGroupId: null }),
    );
  }
  vi.stubEnv("RUNNERS_DIR", root);
  vi.stubEnv("DATA_DIR", join(root, ".data"));
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true });
});

describe("GET /api/storage", () => {
  it("recovers from a failure, then groups the work folder and reuses the measurement", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { api } = await import("../../src/routes");
    measure.mockRejectedValue(new Error("no du"));
    expect((await api.request("/api/storage")).status).toBe(500);

    const sizes: Record<string, number> = { _tool: 5, _actions: 2, _temp: 1, repo: 9 };
    measure.mockReset().mockImplementation(async (paths: string[]) => {
      return new Map(paths.map((path) => [path, sizes[basename(path)] ?? 3]));
    });
    const body = (await (await api.request("/api/storage")).json()) as {
      runnerIds: string[];
      items: object[];
    };
    const measured = measure.mock.calls.length;
    await api.request("/api/storage");

    // measured, with nothing in it
    expect(body.runnerIds).toEqual(["repo@a", "repo@x"]);
    expect(body.items).toEqual([
      { runnerId: "repo@a", kind: "WORKSPACE", name: "repo", sizeBytes: 18 },
      { runnerId: "repo@a", kind: "TOOLS", name: null, sizeBytes: 5 },
      { runnerId: "repo@a", kind: "OTHER", name: null, sizeBytes: 4 },
      { runnerId: "repo@a", kind: "ACTIONS", name: null, sizeBytes: 2 },
    ]);
    expect(measure).toHaveBeenCalledTimes(measured);
  });
});

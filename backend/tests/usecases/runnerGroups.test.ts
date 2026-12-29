import { mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startFakeGitHub } from "../support/fakeGitHub";

// the disk of the test machine may be full
vi.mock("../../src/gateways/system", () => ({
  readSystem: async () => ({ diskUsedBytes: 50, diskTotalBytes: 100 }),
}));

let home: string;
let gitHub: Awaited<ReturnType<typeof startFakeGitHub>>;

async function call(method: string, path: string, body?: object) {
  const { api } = await import("../../src/routes");
  return api.request(path, {
    method,
    ...(body && {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    }),
  });
}
const add = (gitHubUrl: string, customLabels: string[] = [], count = 1) =>
  call("POST", "/api/runners", { gitHubUrl, customLabels, count });
const settle = async () =>
  (await import("../../src/services/operations/runOperations")).settleOperations();
const forget = async () =>
  (await import("../../src/services/runners/readRegistered")).forgetRegistered();
const readGroup = async (id: string) =>
  (await (await call("GET", `/api/runners/${id}/group`)).json()) as {
    labels: string[];
    parallelism: number;
    runnerIds: string[];
    additionIds: string[];
  };
const listNames = () => readdir(join(home, "runners"));

beforeAll(async () => {
  home = await realpath(await mkdtemp(join(tmpdir(), "home-")));
  gitHub = await startFakeGitHub(home, ["owner/repo", "owner"]);
  vi.stubEnv("HOME", home);
  vi.stubEnv("SHELL", "/bin/bash");
  vi.stubEnv("DATA_DIR", join(home, "data"));
  vi.stubEnv("RUNNERS_DIR", join(home, "runners"));
  vi.stubEnv("GITHUB_API_URL", gitHub.address);
  await call("PUT", "/api/github", { token: "good" });
});

beforeEach(forget);

afterAll(async () => {
  gitHub.close();
  for (const id of await listNames()) {
    process.kill(Number(await readFile(join(home, "runners", id, "pid"), "utf8")));
  }
  vi.unstubAllEnvs();
  await rm(home, { recursive: true });
});

// each test goes on with the runners the one before it left
describe("runners that take the same jobs", { timeout: 30_000 }, () => {
  it("belong together by address and labels", async () => {
    // one after the other, so that the numbers are known
    await add("owner/repo", ["ios", "Fast"], 2);
    await settle();
    await add("owner/repo", ["ios"]);
    await settle();

    const group = await readGroup("repo-1");
    expect(group.runnerIds.sort()).toEqual(["repo-1", "repo-2"]);
    expect(group.labels).toEqual(["self-hosted", "macOS", "ARM64", "ios", "Fast"]);
    expect(await readGroup("repo-2")).toMatchObject({ labels: group.labels });
    expect((await readGroup("repo-3")).runnerIds).toEqual(["repo-3"]);
  });

  it("are listed with their custom labels, also while GitHub does not answer", async () => {
    const readLabels = async () => {
      const { runners } = (await (await call("GET", "/api/runners")).json()) as {
        runners: { id: string; customLabels: string[] | null }[];
      };
      return Object.fromEntries(runners.map((item) => [item.id, item.customLabels]));
    };
    const labels = { "repo-1": ["ios", "Fast"], "repo-2": ["ios", "Fast"], "repo-3": ["ios"] };
    // the first answer does not wait for GitHub
    await readLabels();
    await vi.waitFor(async () => expect(await readLabels()).toEqual(labels));

    gitHub.state.failure = 500;
    await forget();
    await readLabels();
    expect(await readLabels()).toEqual(labels);
    gitHub.state.failure = 0;
    await forget();
  });

  it("get one more with the same labels and environment", async () => {
    await writeFile(join(home, "runners/repo-1/.env"), "FROM=1");
    await writeFile(join(home, "runners/repo-3/.env"), "FROM=3");
    gitHub.state.online = false;
    const answer = await call("POST", "/api/runners/repo-3/group");
    expect(answer.status).toBe(202);
    const { id } = (await answer.json()) as { id: string };
    // counted from the start, and only once at the end
    expect(await readGroup("repo-3")).toMatchObject({
      parallelism: 2,
      runnerIds: ["repo-3"],
      additionIds: [id],
    });
    expect((await readGroup("repo-1")).additionIds).toEqual([]);
    gitHub.state.online = true;
    for (const runner of gitHub.state.runners) runner.status = "online";
    await vi.waitFor(async () => expect(await listNames()).toHaveLength(4), 10_000);
    for (const runner of gitHub.state.runners) runner.status = "online";
    await settle();

    const group = await readGroup("repo-3");
    expect(group.runnerIds.sort()).toEqual(["repo-3", "repo-4"]);
    expect(group).toMatchObject({ parallelism: 2, additionIds: [] });
    expect(await readFile(join(home, "runners/repo-4/.env"), "utf8")).toBe("FROM=3");
  });

  it("stay in their runner group of the organization", async () => {
    await add("owner");
    await settle();
    gitHub.state.runners.find(({ target }) => target === "owner")!.runner_group_id = 5;
    await forget();
    await call("POST", "/api/runners/owner-5/group");
    await settle();
    expect((await readGroup("owner-5")).runnerIds.sort()).toEqual(["owner-5", "owner-6"]);
    expect(gitHub.state.runners.at(-1)?.runner_group_id).toBe(5);
  });

  it("work with a GitHub App instead of a token", async () => {
    await call("DELETE", "/api/github");
    expect(await (await call("GET", "/api/runners/repo-1/group")).json()).toMatchObject({
      error: { code: "NOT_CONNECTED" },
    });
    const { action } = (await (
      await call("POST", "/api/github/apps", { owner: "owner", origin: "https://example.com" })
    ).json()) as { action: string };
    gitHub.state.installed = ["owner/repo"];
    const state = new URL(action).searchParams.get("state");
    await call("GET", `/api/github/apps/created?code=new-app&state=${state}`);

    expect((await call("POST", "/api/runners/repo-1/group")).status).toBe(202);
    await settle();
    expect((await readGroup("repo-1")).runnerIds).toHaveLength(3);
  });

  it("are not guessed when GitHub does not know the runner", async () => {
    gitHub.state.runners = gitHub.state.runners.filter(({ name }) => !name.endsWith("-repo-1"));
    const response = await call("POST", "/api/runners/repo-1/group");
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
    expect((await call("GET", "/api/runners/none/group")).status).toBe(404);
    expect((await call("POST", "/api/runners/none/group")).status).toBe(404);
  });
});

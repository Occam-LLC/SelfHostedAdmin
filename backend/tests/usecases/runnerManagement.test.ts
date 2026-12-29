import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startFakeGitHub, writeRunnerFiles } from "../support/fakeGitHub";

// the disk of the test machine may be full
vi.mock("../../src/gateways/system", () => ({
  readSystem: async () => ({ diskUsedBytes: disk.used, diskTotalBytes: 100 }),
}));
const disk = vi.hoisted(() => ({ used: 50 }));

let home: string;
let gitHub: Awaited<ReturnType<typeof startFakeGitHub>>;
type Operation = { id: string; phase: string; error: { code: string } | null };

const load = async () => ({
  ...(await import("../../src/routes")),
  ...(await import("../../src/services/operations/runOperations")),
});
async function call(method: string, path: string, body?: object) {
  const { api } = await load();
  return api.request(path, {
    method,
    ...(body && {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    }),
  });
}
const read = async () =>
  (await (await call("GET", "/api/runner-management")).json()) as {
    isConnected: boolean;
    operations: Operation[];
    unmanaged: { directory: string }[];
  };
const add = (customLabels: string[] = [], count = 1) =>
  call("POST", "/api/runners", { gitHubUrl: "owner/repo", customLabels, count });
const settle = async () => (await load()).settleOperations();
const directoryOf = (id: string) => join(home, "runners", id);
const listRunners = async () =>
  (await (await call("GET", "/api/runners")).json()) as {
    runners: { id: string; status: string; customLabels: string[] | null }[];
    removed: { id: string }[];
  };

/** Starts a stand-in for the process that runs a job. */
function startJob(directory: string) {
  return spawn("bash", ["-c", `exec -a "${directory}/bin/Runner.Worker" sleep 3600`]);
}
const waitForPhase = (phase: string) =>
  vi.waitFor(
    async () => expect((await read()).operations).toMatchObject([{ phase, error: null }]),
    { timeout: 10_000, interval: 100 },
  );

beforeAll(async () => {
  home = await realpath(await mkdtemp(join(tmpdir(), "home-")));
  gitHub = await startFakeGitHub(home);
  vi.stubEnv("HOME", home);
  vi.stubEnv("SHELL", "/bin/bash");
  vi.stubEnv("DATA_DIR", join(home, "data"));
  vi.stubEnv("RUNNERS_DIR", join(home, "runners"));
  vi.stubEnv("GITHUB_API_URL", gitHub.address);
});

beforeEach(() => {
  disk.used = 50;
});

afterAll(async () => {
  gitHub.close();
  for (const id of await readdir(join(home, "runners"))) {
    const pid = await readFile(join(directoryOf(id), "pid"), "utf8").catch(() => "");
    if (pid) process.kill(Number(pid));
  }
  vi.unstubAllEnvs();
  await rm(home, { recursive: true });
});

// each test goes on with the runners the one before it left
describe("managing runners", { timeout: 30_000 }, () => {
  it("needs a GitHub connection", async () => {
    expect(await read()).toMatchObject({ isConnected: false, operations: [] });
    expect((await add()).status).toBe(400);
  });

  it("refuses a token GitHub does not know, and keeps a good one out of the response", async () => {
    const refused = await call("PUT", "/api/github", { token: "bad" });
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({ error: { code: "FORBIDDEN" } });

    const accepted = await call("PUT", "/api/github", { token: "good" });
    expect(await accepted.json()).toEqual({ apps: [], login: "octocat", targets: [] });
    const addresses = await call("GET", "/api/github/addresses");
    expect(await addresses.json()).toEqual({
      addresses: ["https://github.com/owner", "https://github.com/owner/repo"],
    });
  });

  it("refuses requests that other websites send", async () => {
    const { api } = await load();
    const response = await api.request("/api/github", {
      method: "DELETE",
      headers: { "Sec-Fetch-Site": "cross-site" },
    });
    expect(response.status).toBe(403);
    expect((await read()).isConnected).toBe(true);
  });

  it("adds as many runners as asked for, and several to one repository", async () => {
    const answers = await Promise.all([add(["ios"], 2), add()]);
    expect(answers.map(({ status }) => status)).toEqual([202, 202]);
    expect((await add([], 0)).status).toBe(400);
    expect((await add([], 11)).status).toBe(400);
    await settle();

    expect((await read()).operations).toEqual([]);
    const { runners } = await listRunners();
    expect(runners.map(({ status }) => status)).toEqual(["IDLE", "IDLE", "IDLE"]);
    expect(new Set(gitHub.state.runners.map(({ name }) => name)).size).toBe(3);
    const labels = gitHub.state.runners.map((runner) => runner.labels.map(({ name }) => name));
    expect(labels.filter((names) => names.includes("ios"))).toHaveLength(2);
  });

  it("changes no runner when it starts", async () => {
    const before = await listRunners();
    const finished = {
      id: "finished",
      kind: "ADD",
      gitHubUrl: "https://github.com/owner/repo",
      runnerId: before.runners[0]!.id,
      customLabels: [],
      runnerGroupId: null,
      peerId: null,
      runnerName: null,
      phase: "CONNECTING",
      error: null,
    };
    // the second one cannot be read
    const saved = [finished, { ...finished, id: "unknown", kind: "SCALE", target: 1 }];
    await writeFile(join(home, "data/operations.json"), JSON.stringify(saved));
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    await (await load()).resumeOperations();
    await settle();

    expect((await read()).operations).toEqual([]);
    expect((await listRunners()).runners).toEqual(before.runners);
    expect(gitHub.state.runners).toHaveLength(3);
  });

  it("stops, starts and restarts a runner", async () => {
    const id = (await listRunners()).runners[0]!.id;
    const change = async (kind: string) => {
      expect((await call("POST", `/api/runners/${id}/operations`, { kind })).status).toBe(202);
      await settle();
      return (await listRunners()).runners.find((runner) => runner.id === id)?.status;
    };
    expect(await change("STOP")).toBe("STOPPED");
    expect(await change("START")).toBe("IDLE");
    const pid = await readFile(join(directoryOf(id), "pid"), "utf8");
    expect(await change("RESTART")).toBe("IDLE");
    expect(await readFile(join(directoryOf(id), "pid"), "utf8")).not.toBe(pid);
    expect((await call("POST", "/api/runners/none/operations", { kind: "STOP" })).status).toBe(404);
  });

  it("keeps the job records of a runner it deletes", async () => {
    const id = (await listRunners()).runners[0]!.id;
    const diag = join(directoryOf(id), "_diag");
    await mkdir(diag);
    await writeFile(join(diag, "Worker_20260101-000000-utc.log"), "kept");
    const readLabels = async () => (await listRunners()).runners[0]!.customLabels;
    await vi.waitFor(async () => expect(await readLabels()).toBeInstanceOf(Array));
    const customLabels = await readLabels();
    await call("POST", `/api/runners/${id}/operations`, { kind: "DELETE" });
    await settle();

    expect(existsSync(directoryOf(id))).toBe(false);
    expect((await listRunners()).removed).toMatchObject([{ id, customLabels }]);
    const kept = join(home, "data/removed-runners", id, "_diag/Worker_20260101-000000-utc.log");
    expect(await readFile(kept, "utf8")).toBe("kept");
  });

  it("waits for the job of a runner before it deletes the runner", async () => {
    const id = (await listRunners()).runners[0]!.id;
    const job = startJob(directoryOf(id));
    await vi.waitFor(async () =>
      expect((await listRunners()).runners.find((item) => item.id === id)?.status).toBe("BUSY"),
    );
    await call("POST", `/api/runners/${id}/operations`, { kind: "DELETE" });
    await waitForPhase("WAITING_FOR_JOB");
    expect(existsSync(directoryOf(id))).toBe(true);
    const second = await call("POST", `/api/runners/${id}/operations`, { kind: "STOP" });
    expect(second.status).toBe(409);

    job.kill();
    await settle();
    expect(existsSync(directoryOf(id))).toBe(false);
    expect(gitHub.state.runners).toHaveLength(1);
  });

  it("can be canceled while it waits", async () => {
    const id = (await listRunners()).runners[0]!.id;
    const job = startJob(directoryOf(id));
    await vi.waitFor(async () =>
      expect((await listRunners()).runners[0]).toMatchObject({ status: "BUSY" }),
    );
    await call("POST", `/api/runners/${id}/operations`, { kind: "STOP" });
    await waitForPhase("WAITING_FOR_JOB");
    const [operation] = (await read()).operations;
    expect((await call("DELETE", `/api/operations/${operation!.id}`)).status).toBe(204);
    await settle();
    job.kill();

    expect((await read()).operations).toEqual([]);
    expect((await call("DELETE", `/api/operations/${operation!.id}`)).status).toBe(404);
  });

  it("adds a runner while another one waits for its job", async () => {
    const id = (await listRunners()).runners[0]!.id;
    const job = startJob(directoryOf(id));
    await call("POST", `/api/runners/${id}/operations`, { kind: "STOP" });
    await waitForPhase("WAITING_FOR_JOB");
    const [waiting] = (await read()).operations;
    await add();
    await vi.waitFor(async () => expect((await listRunners()).runners).toHaveLength(2), 10_000);
    expect(job.exitCode).toBeNull();
    await call("DELETE", `/api/operations/${waiting!.id}`);
    await settle();
    job.kill();
  });

  it("leaves nothing behind when a runner cannot be added, and can try again", async () => {
    const checksum = gitHub.state.checksum;
    gitHub.state.checksum = "wrong";
    await rm(join(home, "data/downloads"), { recursive: true });
    await add();
    await settle();
    const [failed] = (await read()).operations;
    expect(failed).toMatchObject({ phase: "DOWNLOADING", error: { code: "FAILED" } });
    expect(await readdir(join(home, "runners"))).toHaveLength(2);

    gitHub.state.checksum = checksum;
    disk.used = 95;
    await call("POST", `/api/operations/${failed!.id}/retry`);
    await settle();
    expect((await read()).operations).toMatchObject([{ error: { code: "DISK_FULL" } }]);

    disk.used = 50;
    await call("POST", `/api/operations/${failed!.id}/retry`);
    await settle();
    expect((await read()).operations).toEqual([]);
    expect(await readdir(join(home, "runners"))).toHaveLength(3);
    expect((await call("POST", `/api/operations/${failed!.id}/retry`)).status).toBe(404);
  });

  it("undoes a registration when the runner never connects", async () => {
    gitHub.state.online = false;
    await add();
    await waitForPhase("CONNECTING");
    const [operation] = (await read()).operations;
    expect((await listRunners()).runners).toHaveLength(3);
    await call("DELETE", `/api/operations/${operation!.id}`);
    await settle();
    gitHub.state.online = true;

    expect(gitHub.state.runners).toHaveLength(3);
    expect(await readdir(join(home, "runners"))).toHaveLength(3);
  });

  it("cleans up a half installed runner after a restart", async () => {
    const directory = directoryOf("repo-99");
    writeRunnerFiles(directory, gitHub.address);
    await writeFile(join(directory, ".selfhostedadmin-unlisted"), "");
    await (await load()).resumeOperations();
    await settle();
    expect(existsSync(directory)).toBe(false);
  });

  it("takes over a runner set up by hand with its registration", async () => {
    const byHand = join(home, "actions-runner");
    writeRunnerFiles(byHand, gitHub.address);
    // what the runner's own update leaves behind
    await rename(join(byHand, "bin"), join(byHand, "bin.2"));
    await symlink(join(byHand, "bin.2"), join(byHand, "bin"));
    const { id, name } = gitHub.register("owner/repo", "by-hand", ["old"]);
    await writeFile(
      join(byHand, ".runner"),
      JSON.stringify({
        agentId: id,
        agentName: name,
        gitHubUrl: "https://github.com/owner/repo",
      }),
    );
    const { installService, startService } = await import("../../src/gateways/runnerPrograms");
    await installService(byHand);
    await startService(byHand);
    await mkdir(join(byHand, "_work/_tool"), { recursive: true });
    await mkdir(join(byHand, "_work/repo"), { recursive: true });
    expect((await read()).unmanaged).toMatchObject([{ directory: byHand, name }]);

    expect((await call("POST", "/api/runners/import")).status).toBe(202);
    await settle();

    const { unmanaged, operations } = await read();
    expect({ unmanaged, operations }).toEqual({ unmanaged: [], operations: [] });
    expect((await listRunners()).runners[0]).toMatchObject({
      id: "actions-runner",
      status: "IDLE",
    });
    expect(await readdir(join(directoryOf("actions-runner"), "_work"))).toEqual(["repo"]);
  });

  it("goes on with a runner that a restart left moved but not started", async () => {
    const directory = directoryOf("actions-runner");
    const { stopService, uninstallService } = await import("../../src/gateways/runnerPrograms");
    await stopService(directory);
    await uninstallService(directory);
    const origin = join(home, "actions-runner");
    await writeFile(
      join(directory, ".selfhostedadmin-takeover"),
      JSON.stringify({ from: origin, wasRunning: true }),
    );
    const { startOperation } = await load();
    const gitHubUrl = "https://github.com/owner/repo";
    await startOperation({ kind: "IMPORT", gitHubUrl, runnerId: origin });
    await settle();

    const { runners } = await listRunners();
    expect(runners.find(({ id }) => id === "actions-runner")?.status).toBe("IDLE");
    expect(await readdir(directory)).not.toContain(".selfhostedadmin-takeover");
  });

  it("can delete a runner that GitHub does not let go from this machine only", async () => {
    const change = (kind: string) =>
      call("POST", "/api/runners/actions-runner/operations", { kind });
    gitHub.state.failure = 404;
    await change("DELETE");
    await settle();
    expect((await read()).operations).toMatchObject([{ error: { code: "NOT_FOUND" } }]);
    expect(existsSync(directoryOf("actions-runner"))).toBe(true);

    expect((await change("FORGET")).status).toBe(202);
    await settle();
    gitHub.state.failure = 0;
    expect((await read()).operations).toEqual([]);
    expect(existsSync(directoryOf("actions-runner"))).toBe(false);
  });

  it("stops a new runner it cannot unregister, and removes it later", async () => {
    gitHub.state.online = false;
    await add();
    await waitForPhase("CONNECTING");
    const [operation] = (await read()).operations;
    gitHub.state.failure = 500;
    await call("DELETE", `/api/operations/${operation!.id}`);
    await settle();
    expect((await read()).operations).toMatchObject([{ error: { code: "FAILED" } }]);
    const [left] = (await readdir(join(home, "runners"))).filter((id) =>
      existsSync(join(directoryOf(id), ".selfhostedadmin-unlisted")),
    );
    expect(existsSync(join(directoryOf(left!), "pid"))).toBe(false);

    gitHub.state.failure = 0;
    gitHub.state.online = true;
    await call("DELETE", `/api/operations/${operation!.id}`);
    await settle();
    expect(existsSync(directoryOf(left!))).toBe(false);
  });

  it("can add a runner right after a cancel", async () => {
    gitHub.state.online = false;
    await add();
    await waitForPhase("CONNECTING");
    const [operation] = (await read()).operations;
    gitHub.state.online = true;
    await call("DELETE", `/api/operations/${operation!.id}`);
    const next = (await (await add()).json()) as Operation;
    expect(next.id).not.toBe(operation!.id);
    await settle();
    expect((await listRunners()).runners).toHaveLength(4);
  });

  it("puts a runner back when it cannot be taken over", async () => {
    const byHand = join(home, "second-runner");
    writeRunnerFiles(byHand, gitHub.address);
    await writeFile(
      join(byHand, ".runner"),
      JSON.stringify({
        agentId: 77,
        agentName: "second",
        gitHubUrl: "https://github.com/owner/repo",
      }),
    );
    const { startService } = await import("../../src/gateways/runnerPrograms");
    await startService(byHand);
    await writeFile(join(byHand, "refuse-start"), "");
    await call("POST", "/api/runners/import");
    await settle();

    expect((await read()).operations).toMatchObject([{ error: { code: "FAILED" } }]);
    expect(existsSync(join(byHand, ".runner"))).toBe(true);
    expect((await read()).unmanaged).toHaveLength(1);
    await rm(byHand, { recursive: true });
  });

  it("forgets the token", async () => {
    expect((await call("DELETE", "/api/github")).status).toBe(204);
    expect(await (await call("GET", "/api/github")).json()).toMatchObject({
      login: null,
      targets: [{ error: { code: "NOT_CONNECTED" } }],
    });
  });
});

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
import { basename, join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startFakeGitHub, writeRunnerFiles } from "../support/fakeGitHub";

// the disk of the test machine may be full
vi.mock("../../src/gateways/system", () => ({
  readSystem: async () => ({ diskUsedBytes: disk.used, diskTotalBytes: 100 }),
}));
const disk = vi.hoisted(() => ({ used: 50 }));

let home: string;
let gitHub: Awaited<ReturnType<typeof startFakeGitHub>>;
type Runner = {
  id: string;
  instances: { directory: string; name: string; status: string }[];
};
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
const add = (customLabels: string[] = [], parallelism = 1) =>
  call("POST", "/api/runners", { gitHubUrl: "owner/repo", customLabels, parallelism });
const settle = async () => (await load()).settleOperations();
const directoryOf = (id: string) => join(home, "runners", id);
const listRunners = async () =>
  (await (await call("GET", "/api/runners")).json()) as {
    runners: Runner[];
    creating: { name: string; parallelism: number; hasFailed: boolean }[];
    removed: { id: string; removedInstances: { name: string }[] }[];
  };

/** The first instance of each runner, which is the only one in most tests. */
const listInstances = async () =>
  (await listRunners()).runners.map(({ id, instances }) => ({ ...instances[0]!, id }));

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

  it("adds runners at the same time, each with its parallelism", async () => {
    const answers = await Promise.all([add(["ios"], 2), add()]);
    expect(answers.map(({ status }) => status)).toEqual([202, 202]);
    // the first of them is still being installed
    expect((await listRunners()).creating).toMatchObject([
      { name: "repo", parallelism: 2, hasFailed: false },
      { name: "repo", parallelism: 1, hasFailed: false },
    ]);
    expect((await add(["ios"])).status).toBe(409);
    expect((await add(["other"], 0)).status).toBe(400);
    expect((await add(["other"], 21)).status).toBe(400);
    await settle();

    expect((await read()).operations).toEqual([]);
    const { runners, creating } = await listRunners();
    expect(creating).toEqual([]);
    expect(runners.map(({ id, instances }) => [id, instances.map(({ status }) => status)])).toEqual(
      [
        ["repo@ios", ["IDLE", "IDLE"]],
        ["repo@self-hosted", ["IDLE"]],
      ],
    );
    expect(new Set(gitHub.state.runners.map(({ name }) => name)).size).toBe(3);
  });

  it("changes no runner when it starts", async () => {
    const before = await listRunners();
    const finished = {
      id: "finished",
      kind: "ADD",
      gitHubUrl: "https://github.com/owner/repo",
      customLabels: ["ios"],
      runnerGroupId: null,
      parallelism: 2,
      directories: null,
      origin: null,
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

  it("stops, starts and restarts a runner as a whole", async () => {
    const change = async (kind: string) => {
      expect((await call("POST", "/api/runners/repo@ios/operations", { kind })).status).toBe(202);
      await settle();
      const runner = (await listRunners()).runners.find(({ id }) => id === "repo@ios")!;
      return runner.instances.map(({ status }) => status);
    };
    const { directory } = (await listInstances())[0]!;
    expect(await change("STOP")).toEqual(["STOPPED", "STOPPED"]);
    expect(await change("START")).toEqual(["IDLE", "IDLE"]);
    const pid = await readFile(join(directory, "pid"), "utf8");
    expect(await change("RESTART")).toEqual(["IDLE", "IDLE"]);
    expect(await readFile(join(directory, "pid"), "utf8")).not.toBe(pid);
    expect((await call("POST", "/api/runners/none/operations", { kind: "STOP" })).status).toBe(404);
  });

  it("keeps the job records of a runner it deletes", async () => {
    const { directory, name } = (await listInstances())[1]!;
    const diag = join(directory, "_diag");
    await mkdir(diag);
    await writeFile(join(diag, "Worker_20260101-000000-utc.log"), "kept");
    await call("POST", "/api/runners/repo@self-hosted/operations", { kind: "DELETE" });
    await settle();

    expect(existsSync(directory)).toBe(false);
    expect((await listRunners()).removed).toMatchObject([
      { id: "repo@self-hosted", removedInstances: [{ name }] },
    ]);
    const kept = join(home, "data/removed-runners", basename(directory), "_diag");
    expect(await readFile(join(kept, "Worker_20260101-000000-utc.log"), "utf8")).toBe("kept");
  });

  it("waits for a job before it stops what runs it, and can be canceled", async () => {
    const { directory } = (await listInstances())[0]!;
    const job = startJob(directory);
    await vi.waitFor(async () => expect((await listInstances())[0]?.status).toBe("BUSY"));
    await call("POST", "/api/runners/repo/operations", { kind: "STOP" });
    // the other one has no job to wait for
    await vi.waitFor(async () =>
      expect((await listRunners()).runners[0]!.instances.map(({ status }) => status)).toEqual([
        "BUSY",
        "STOPPED",
      ]),
    );
    await waitForPhase("WAITING_FOR_JOB");
    const second = await call("POST", "/api/runners/repo/operations", { kind: "DELETE" });
    expect(second.status).toBe(409);
    // another runner does not have to wait
    await add();
    await vi.waitFor(async () => expect((await listRunners()).runners).toHaveLength(2), 10_000);

    const [operation] = (await read()).operations;
    expect((await call("DELETE", `/api/operations/${operation!.id}`)).status).toBe(204);
    await settle();
    expect(job.exitCode).toBeNull();
    job.kill();
    expect((await read()).operations).toEqual([]);
    expect((await call("DELETE", `/api/operations/${operation!.id}`)).status).toBe(404);
    await call("POST", "/api/runners/repo@ios/operations", { kind: "START" });
    await settle();
  });

  it("leaves nothing behind when a runner cannot be added, and can try again", async () => {
    const checksum = gitHub.state.checksum;
    gitHub.state.checksum = "wrong";
    await rm(join(home, "data/downloads"), { recursive: true });
    await add(["one"]);
    await settle();
    const [failed] = (await read()).operations;
    expect(failed).toMatchObject({ phase: "DOWNLOADING", error: { code: "FAILED" } });
    // it stays in the list until it is retried or dismissed
    expect((await listRunners()).creating).toMatchObject([{ name: "repo (one)", hasFailed: true }]);
    expect(await readdir(join(home, "runners"))).toHaveLength(3);

    gitHub.state.checksum = checksum;
    disk.used = 95;
    await call("POST", `/api/operations/${failed!.id}/retry`);
    await settle();
    expect((await read()).operations).toMatchObject([{ error: { code: "DISK_FULL" } }]);

    disk.used = 50;
    await call("POST", `/api/operations/${failed!.id}/retry`);
    await settle();
    expect((await read()).operations).toEqual([]);
    expect(await readdir(join(home, "runners"))).toHaveLength(4);
    expect((await call("POST", `/api/operations/${failed!.id}/retry`)).status).toBe(404);
  });

  it("undoes a registration when the runner never connects", async () => {
    gitHub.state.online = false;
    await add(["two"]);
    await waitForPhase("CONNECTING");
    const [operation] = (await read()).operations;
    const listed = await listRunners();
    expect(listed.runners).toHaveLength(3);
    expect(listed.creating).toMatchObject([{ name: "repo (two)", hasFailed: false }]);
    await call("DELETE", `/api/operations/${operation!.id}`);
    await settle();
    gitHub.state.online = true;

    expect(gitHub.state.runners).toHaveLength(4);
    expect(await readdir(join(home, "runners"))).toHaveLength(4);
    // nobody has seen it, so it is not one that was removed
    expect((await listRunners()).removed).toEqual([]);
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
    expect((await listRunners()).runners.find((runner) => runner.id === "repo@old")).toMatchObject({
      instances: [{ name: "by-hand", number: null, status: "IDLE" }],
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
    const traits = { gitHubUrl, customLabels: null, runnerGroupId: null };
    await startOperation({ kind: "IMPORT", ...traits, origin });
    await settle();

    expect((await listInstances()).find(({ id }) => id === "repo@old")?.status).toBe("IDLE");
    expect(await readdir(directory)).not.toContain(".selfhostedadmin-takeover");
  });

  it("can delete a runner that GitHub does not let go from this machine only", async () => {
    const change = (kind: string) => call("POST", "/api/runners/repo@old/operations", { kind });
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
    await add(["three"]);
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
    await add(["three"]);
    await waitForPhase("CONNECTING");
    const [operation] = (await read()).operations;
    gitHub.state.online = true;
    await call("DELETE", `/api/operations/${operation!.id}`);
    const next = (await (await add(["three"])).json()) as Operation;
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
    // it would join a runner whose number is just being changed
    gitHub.state.online = false;
    await add(["four"]);
    expect((await call("POST", "/api/runners/import")).status).toBe(409);
    const [adding] = (await read()).operations;
    await call("DELETE", `/api/operations/${adding!.id}`);
    await settle();
    gitHub.state.online = true;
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

import { ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startFakeGitHub, writeRunnerFiles } from "../support/fakeGitHub";

// the disk of the test machine may be full
vi.mock("../../src/gateways/system", () => ({
  readSystem: async () => ({ diskUsedBytes: 50, diskTotalBytes: 100 }),
}));

type Runner = {
  id: string;
  name: string;
  parallelism: number;
  instances: { name: string; number: number | null; status: string; directory: string }[];
  removedInstances: { name: string; number: number | null }[];
};
type Job = { runnerId: string; name: string; result: string; instance: { number: number | null } };

const REPOSITORY = "owner/etax-agent";
let home: string;
let gitHub: Awaited<ReturnType<typeof startFakeGitHub>>;
const processes: ChildProcess[] = [];
const directoryOf = (id: string) => join(home, "runners", id);
const stamp = (time: number) => `${new Date(time).toISOString().slice(0, 19).replace("T", " ")}Z`;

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
const read = async <T>(path: string) => (await (await call("GET", path)).json()) as T;
const list = () => read<{ runners: Runner[]; removed: Runner[] }>("/api/runners");
const find = async (id: string) => (await list()).runners.find((runner) => runner.id === id);
const operations = async () =>
  (await read<{ operations: { id: string; phase: string }[] }>("/api/runner-management"))
    .operations;
const resize = (id: string, parallelism: number) =>
  call("PUT", `/api/runners/${id}/parallelism`, { parallelism });
const settle = async () =>
  (await import("../../src/services/operations/runOperations")).settleOperations();
const forget = async () =>
  (await import("../../src/services/runners/readRegistered")).forgetRegistered();

/** Starts a stand-in for a program of a runner. */
function start(directory: string, program: string) {
  const child = spawn("bash", ["-c", `exec -a "${directory}/bin/Runner.${program}" sleep 3600`]);
  processes.push(child);
  return child;
}

/** Leaves a runner the way it was on a machine before runners were shown by their labels. */
async function install(number: number, labels: string[], jobs: string[]) {
  const id = `etax-agent-${number}`;
  const name = `mini-${id}`;
  const directory = directoryOf(id);
  const registered = gitHub.register(REPOSITORY, name, labels);
  writeRunnerFiles(directory, gitHub.address);
  const service = join(home, "Library", "Logs", id);
  await mkdir(service, { recursive: true });
  await writeFile(join(directory, ".service"), join(home, "Library/LaunchAgents", `${id}.plist`));
  await writeFile(
    join(directory, ".runner"),
    JSON.stringify({
      agentId: registered.id,
      agentName: name,
      gitHubUrl: `https://github.com/${REPOSITORY}`,
    }),
  );
  const lines = jobs.flatMap((job, index) => {
    const at = Date.now() - (60 - index * 10 - number) * 60_000;
    return [
      `${stamp(at)}: Running job: ${job}`,
      `${stamp(at + 60_000)}: Job ${job} completed with result: Succeeded`,
    ];
  });
  await writeFile(join(service, "stdout.log"), `${lines.join("\n")}\n`);
  const listener = start(directory, "Listener");
  await writeFile(join(directory, "pid"), String(listener.pid));
  return directory;
}

beforeAll(async () => {
  home = await realpath(await mkdtemp(join(tmpdir(), "home-")));
  gitHub = await startFakeGitHub(home, [REPOSITORY, "owner"]);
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
  for (const id of await readdir(join(home, "runners"))) {
    const pid = await readFile(join(directoryOf(id), "pid"), "utf8").catch(() => "");
    try {
      if (pid) process.kill(Number(pid));
    } catch {
      // has ended already
    }
  }
  for (const child of processes) child.kill();
  vi.unstubAllEnvs();
  await rm(home, { recursive: true });
});

// each test goes on with the runners the one before it left
describe("a runner with several registrations", { timeout: 30_000 }, () => {
  let job: ChildProcess;

  it("is one runner, with the jobs of all of them", async () => {
    for (const number of [1, 2, 3, 4]) await install(number, ["etax-agent"], ["build", "test"]);
    // a fifth one was removed before, and has a job in the history, but no labels
    await writeFile(join(home, "data/runner-number.json"), "4");
    const archive = join(home, "data/removed-runners/etax-agent-0");
    await mkdir(archive, { recursive: true });
    const removed = await install(0, ["etax-agent"], ["old"]);
    for (const file of [".runner", ".service"])
      await rename(join(removed, file), join(archive, file));
    await rm(removed, { recursive: true });
    const at = new Date().toISOString();
    await writeFile(join(archive, "removed.json"), JSON.stringify({ addedAt: at, removedAt: at }));
    job = start(directoryOf("etax-agent-3"), "Worker");

    await vi.waitFor(async () =>
      expect((await find("etax-agent"))?.instances.map(({ status }) => status)).toEqual([
        "IDLE",
        "IDLE",
        "BUSY",
        "IDLE",
      ]),
    );
    const { runners, removed: gone } = await list();
    expect(gone).toEqual([]);
    expect(runners).toMatchObject([
      { id: "etax-agent", name: "etax-agent", parallelism: 4, removedInstances: [{ number: 0 }] },
    ]);
    expect(runners[0]!.instances.map(({ number }) => number)).toEqual([1, 2, 3, 4]);

    const { jobs } = await read<{ jobs: Job[] }>("/api/jobs");
    expect(jobs).toHaveLength(9);
    expect(new Set(jobs.map(({ runnerId }) => runnerId))).toEqual(new Set(["etax-agent"]));
    expect(jobs.filter(({ instance }) => instance.number === 0)).toMatchObject([{ name: "old" }]);
    // nothing was changed to get there
    expect(job.exitCode).toBeNull();
    expect(gitHub.state.requests.filter((item) => /^(POST|DELETE)/.test(item))).toEqual([]);
  });

  it("stays one while GitHub does not answer", async () => {
    gitHub.state.failure = 500;
    await list();
    expect((await find("etax-agent"))?.instances).toHaveLength(4);
    gitHub.state.failure = 0;
  });

  it("loses the idle ones first, and none that has a job", async () => {
    expect((await resize("etax-agent", 2)).status).toBe(202);
    expect(await find("etax-agent")).toMatchObject({ parallelism: 2 });
    await settle();
    expect((await find("etax-agent"))?.instances.map(({ number }) => number)).toEqual([1, 3]);
    expect(job.exitCode).toBeNull();
    expect(existsSync(directoryOf("etax-agent-3"))).toBe(true);
    // the jobs of the removed ones are still those of the runner
    const { jobs } = await read<{ jobs: Job[] }>("/api/jobs");
    expect(jobs.filter(({ runnerId }) => runnerId === "etax-agent")).toHaveLength(9);
  });

  it("gets more with the same labels and environment", async () => {
    await writeFile(join(directoryOf("etax-agent-1"), ".env"), "FROM=1");
    // what the runner was numbered by hand must not come back for another one
    await writeFile(join(home, "data/runner-number.json"), "2");
    await resize("etax-agent", 3);
    await settle();
    const runner = await find("etax-agent");
    expect(runner?.instances.map(({ number }) => number)).toEqual([1, 3, 5]);
    expect(gitHub.state.runners.at(-1)?.labels.map(({ name }) => name)).toContain("etax-agent");
    expect(await readFile(join(directoryOf("etax-agent-5"), ".env"), "utf8")).toBe("FROM=1");
  });

  it("goes on to the number that was asked for last", async () => {
    gitHub.state.online = false;
    await resize("etax-agent", 6);
    await vi.waitFor(
      async () => expect(await operations()).toMatchObject([{ phase: "CONNECTING" }]),
      10_000,
    );
    // the one that is being installed is not wanted any more
    expect((await resize("etax-agent", 3)).status).toBe(202);
    await settle();
    gitHub.state.online = true;
    expect(await operations()).toEqual([]);
    expect(await find("etax-agent")).toMatchObject({ parallelism: 3 });
    expect(gitHub.state.runners).toHaveLength(3 + 1);
  });

  it("finishes the one it was removing before a restart, and no other", async () => {
    const [idle] = (await find("etax-agent"))!.instances.filter(({ status }) => status === "IDLE");
    const { agentId } = JSON.parse(
      await readFile(join(directoryOf("etax-agent-3"), ".runner"), "utf8"),
    ) as { agentId: number };
    // the job arrived just before GitHub was told
    const registered = gitHub.state.runners;
    gitHub.state.runners = registered.filter(({ id }) => id !== agentId);
    await writeFile(join(directoryOf("etax-agent-3"), ".selfhostedadmin-leaving"), "");
    await resize("etax-agent", 2);
    await vi.waitFor(async () =>
      expect(await operations()).toMatchObject([{ phase: "WAITING_FOR_JOB" }]),
    );
    expect(existsSync(idle!.directory)).toBe(true);
    expect((await find("etax-agent"))?.instances).toHaveLength(3);
    await call("DELETE", `/api/operations/${(await operations())[0]!.id}`);
    await settle();
    await rm(join(directoryOf("etax-agent-3"), ".selfhostedadmin-leaving"));
    gitHub.state.runners = registered;
  });

  it("gets no label twice, and none that every runner has", async () => {
    const response = await call("POST", "/api/runners", {
      gitHubUrl: REPOSITORY,
      customLabels: ["macOS", "ETAX-agent", "etax-agent"],
      parallelism: 2,
    });
    expect(response.status).toBe(409);
  });

  it("cannot be added twice, but another one can", async () => {
    const add = (gitHubUrl: string, customLabels: string[]) =>
      call("POST", "/api/runners", { gitHubUrl, customLabels, parallelism: 1 });
    expect((await add(REPOSITORY, ["ETAX-agent"])).status).toBe(409);
    expect((await add("owner", ["etax-agent"])).status).toBe(202);
    await settle();
    const { runners } = await list();
    expect(runners.map(({ id }) => id)).toEqual(["etax-agent@etax-agent", "etax-agent@owner"]);
  });

  it("stays in its runner group of the organization", async () => {
    gitHub.state.runners.find(({ target }) => target === "owner")!.runner_group_id = 5;
    await forget();
    await list();
    await vi.waitFor(async () => {
      await resize("etax-agent@owner", 2);
      await settle();
      expect(gitHub.state.runners.at(-1)).toMatchObject({ target: "owner", runner_group_id: 5 });
    });
    expect((await find("etax-agent@owner"))?.instances).toHaveLength(2);
  });

  it("stays stopped when it gets bigger", async () => {
    const id = "etax-agent@owner";
    await call("POST", `/api/runners/${id}/operations`, { kind: "STOP" });
    await settle();
    await resize(id, 3);
    await settle();
    expect((await find(id))?.instances.map(({ status }) => status)).toEqual([
      "STOPPED",
      "STOPPED",
      "STOPPED",
    ]);
  });

  it("works with a GitHub App instead of a token", async () => {
    await call("DELETE", "/api/github");
    expect((await resize("etax-agent@etax-agent", 4)).status).toBe(400);
    const { action } = (await (
      await call("POST", "/api/github/apps", { owner: "owner", origin: "https://example.com" })
    ).json()) as { action: string };
    gitHub.state.installed = [REPOSITORY];
    const state = new URL(action).searchParams.get("state");
    await call("GET", `/api/github/apps/created?code=new-app&state=${state}`);

    expect((await resize("etax-agent@etax-agent", 4)).status).toBe(202);
    await settle();
    expect((await find("etax-agent@etax-agent"))?.instances).toHaveLength(4);
  });

  it("is deleted as a whole, each part after its own job", async () => {
    const id = "etax-agent@etax-agent";
    await call("POST", `/api/runners/${id}/operations`, { kind: "DELETE" });
    await vi.waitFor(async () => expect((await find(id))?.instances).toHaveLength(1), 10_000);
    expect(job.exitCode).toBeNull();
    expect((await resize(id, 2)).status).toBe(409);
    job.kill();
    await settle();
    const { runners, removed } = await list();
    // the one that is left does not need the longer address any more
    expect(runners.map((runner) => runner.id)).toEqual(["etax-agent"]);
    expect(removed).toMatchObject([{ id }]);
    const { jobs } = await read<{ jobs: Job[] }>("/api/jobs");
    expect(jobs.filter(({ runnerId }) => runnerId === id)).toHaveLength(9);
    expect((await resize(id, 2)).status).toBe(404);
  });

  it("is not guessed when GitHub does not know the labels", async () => {
    const directory = await install(20, ["etax-agent"], []);
    gitHub.state.runners.pop();
    await forget();
    expect(await find("unknown@etax-agent")).toMatchObject({ customLabels: null });
    expect((await resize("unknown@etax-agent", 2)).status).toBe(400);
    const same = { gitHubUrl: REPOSITORY, customLabels: ["etax-agent"], parallelism: 1 };
    expect((await call("POST", "/api/runners", same)).status).toBe(400);
    expect(existsSync(directory)).toBe(true);
  });
});

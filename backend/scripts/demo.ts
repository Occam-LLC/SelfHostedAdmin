/**
 * Serves the dashboard with made-up runners, for screenshots and for trying it without a runner.
 * A stand-in for GitHub runs next to it, so that runners can be added and removed too.
 * Run `bun run build` first, then `bun run demo`.
 */
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startFakeGitHub, writeRunnerFiles } from "../tests/support/fakeGitHub";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const storefrontJobs = [
  ["CI", "test", 6],
  ["CI", "lint", 2],
  ["Deploy", "deploy", 4],
] as const;

const runners = [
  // one runner that takes four jobs at a time
  ...(["busy", "idle", "busy", "idle"] as const).map((state) => ({
    repository: "acme/storefront" as const,
    state,
    labels: ["mac-mini"],
    jobs: storefrontJobs,
  })),
  {
    repository: "acme/payments-api",
    state: "idle",
    labels: ["mac-mini", "docker"],
    jobs: [
      ["CI", "integration", 9],
      ["Release", "publish", 3],
    ],
  },
  {
    repository: "acme/mobile",
    state: "stopped",
    labels: ["mac-mini", "ios"],
    jobs: [["Build", "ios", 14]],
  },
  {
    repository: "acme/mobile",
    state: "idle",
    labels: ["mac-mini", "android"],
    jobs: [["Build", "android", 8]],
  },
] as const;

// a fixed seed keeps the demo the same from run to run
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const root = await realpath(await mkdtemp(join(tmpdir(), "demo-runners-")));
const runnersDirectory = join(root, "runners");
const gitHub = await startFakeGitHub(root, [
  ...new Set(runners.map(({ repository }) => repository)),
]);
const children: Bun.Subprocess[] = [];
const iso = (time: number) => new Date(time).toISOString().slice(0, 19);
const stamp = (time: number) => `${iso(time).replace("T", " ")}Z`;
const fileStamp = (time: number) => iso(time).replace(/[-:]/g, "").replace("T", "-");

const workerLog = (repository: string, workflow: string, job: string, id: number) => `
[INFO JobRunner] Job ID ${jobId(id)}
  "jobDisplayName": "${job}",
  { "k": "repository", "v": "${repository}" }
  { "k": "run_id", "v": "${1_000_000 + id}" }
  { "k": "workflow", "v": "${workflow}" }
  { "k": "check_run_id", "v": ${2_000_000 + id}.0 }
`;

const jobId = (id: number) => `00000000-0000-0000-0000-${String(id).padStart(12, "0")}`;

/** Writes steps the way the worker log does. A step without a result is still running. */
function stepsLog(start: number, steps: readonly (readonly [string, number, string | null])[]) {
  let at = start;
  return steps
    .flatMap(([name, seconds, result]) => {
      const begin = `[${stamp(at)} INFO StepsRunner] Processing step: DisplayName='${name}'`;
      at += seconds * 1000;
      const end = `[${stamp(at)} INFO StepsRunner] No need for updating job result with current step result '${result}'.`;
      return result ? [begin, end] : [begin];
    })
    .join("\n");
}

const pageLog = (start: number, lines: string[]) =>
  lines.map((line, index) => `${iso(start + index * 700)}.000Z ${line}\n`).join("");

const data = join(root, ".data");
const savedLogs = join(data, "logs");
// what the dashboard would have recorded while the past jobs ran
const records: Record<string, object> = {};

let id = 0;
for (const [index, runner] of runners.entries()) {
  const directoryName = `${runner.repository.split("/")[1]}-${index + 1}`;
  const name = `mac-mini-${directoryName}`;
  const registered = gitHub.register(runner.repository, name, [...runner.labels]);
  const directory = join(runnersDirectory, directoryName);
  const service = `actions.runner.${name}`;
  const logs = join(root, "Library", "Logs", service);
  await mkdir(join(directory, "_diag", "pages"), { recursive: true });
  writeRunnerFiles(directory, gitHub.address);
  await mkdir(logs, { recursive: true });
  await writeFile(
    join(directory, ".runner"),
    JSON.stringify({
      agentId: registered.id,
      agentName: name,
      gitHubUrl: `https://github.com/${runner.repository}`,
    }),
  );
  await writeFile(
    join(directory, ".service"),
    join(root, "Library", "LaunchAgents", `${service}.plist`),
  );

  const lines = ["Current runner version: '2.339.1'"];
  let time = Date.now() - 29 * DAY;
  const end = Date.now() - 20 * MINUTE;
  while (time < end) {
    const [workflow, job, minutes] = runner.jobs[Math.floor(random() * runner.jobs.length)]!;
    const duration = minutes * MINUTE * (0.8 + random() * 0.4);
    const roll = random();
    const result = roll < 0.07 ? "Failed" : roll < 0.1 ? "Canceled" : "Succeeded";
    lines.push(`${stamp(time)}: Running job: ${job}`);
    lines.push(`${stamp(time + duration)}: Job ${job} completed with result: ${result}`);
    const log = join(directory, "_diag", `Worker_${fileStamp(time)}-utc.log`);
    const seconds = Math.floor(duration / 1000);
    const steps = stepsLog(time, [
      ["Run actions/checkout@v5", 6, "Succeeded"],
      ["Install dependencies", 30, "Succeeded"],
      [`Run ${job}`, seconds - 38, result],
      ["Upload the report", 0, result === "Succeeded" ? "Succeeded" : "Skipped"],
    ]);
    await writeFile(log, workerLog(runner.repository, workflow, job, ++id) + steps);
    // older logs are gone, to show what that looks like
    if (time > Date.now() - 7 * DAY) {
      await mkdir(join(savedLogs, jobId(id)), { recursive: true });
      const saved = join(savedLogs, jobId(id), "1.log");
      const output = pageLog(time, [
        "##[group]Run bun install",
        "bun install",
        "##[endgroup]",
        `##[group]Run bun run ${job}`,
        `bun run ${job}`,
        "##[endgroup]",
        result === "Succeeded" ? `${job} finished` : `##[error]${job} ${result.toLowerCase()}`,
      ]);
      await writeFile(saved, output);
      await writeFile(join(savedLogs, jobId(id), "complete"), "");
      await utimes(saved, new Date(time + duration), new Date(time + duration));
    }
    records[jobId(id)] = {
      recordedAt: time,
      seenUntil: "",
      lookups:
        job === "lint"
          ? []
          : [
              { key: "node-cache-Linux-x64-npm-5f1c0a7e", outcome: "HIT" },
              { key: "build-main-41d09be2", outcome: random() < 0.3 ? "MISS" : "PARTIAL" },
            ],
    };
    // jobs cluster in the last day, so that the 24 hour views have something to show
    const gap = time > Date.now() - DAY ? 40 : 300;
    time += duration + random() * gap * MINUTE;
  }

  if (runner.state === "busy") {
    const [workflow, job] = runner.jobs[0];
    const started = Date.now() - 3 * MINUTE;
    lines.push(`${stamp(started)}: Running job: ${job}`);
    const steps = stepsLog(started + 3000, [
      ["Run actions/checkout@v5", 6, "Succeeded"],
      ["Run actions/setup-node@v5", 9, "Succeeded"],
      ["Restore the build cache", 14, "Succeeded"],
      ["Update snapshots", 0, "Skipped"],
      ["Install dependencies", 41, "Succeeded"],
      ["Run tests", 0, null],
    ]);
    await writeFile(
      join(directory, "_diag", `Worker_${fileStamp(started)}-utc.log`),
      workerLog(runner.repository, workflow, job, ++id) + steps,
    );
    const output = pageLog(started, [
      "Cache hit for: node-cache-Linux-x64-npm-5f1c0a7e",
      "Cache restored from key: node-cache-Linux-x64-npm-5f1c0a7e",
      "Cache hit for restore-key: build-main-41d09be2",
      "Cache restored from key: build-main-41d09be2",
      "Cache not found for input keys: playwright-1.58.0",
      "##[group]Run bun test",
      "bun test",
      "##[endgroup]",
      ...["cart", "checkout", "catalog", "search", "account", "orders"].flatMap((area) =>
        ["renders", "validates input", "handles errors", "saves changes"].map(
          (behavior) => `(pass) ${area} > ${behavior} [${(random() * 90 + 5).toFixed(2)}ms]`,
        ),
      ),
    ]);
    const page = `timeline_${jobId(id)}_1.log`;
    await writeFile(join(directory, "_diag", "pages", page), output);
  }
  if (runner.state !== "stopped") {
    const repository = runner.repository.split("/")[1]!;
    const sizes = { _tool: 24, _actions: 3, [repository]: 60, _temp: 1 };
    for (const [name, megabytes] of Object.entries(sizes)) {
      await mkdir(join(directory, "_work", name), { recursive: true });
      await writeFile(join(directory, "_work", name, "data"), Buffer.alloc(megabytes * 2 ** 20, 1));
    }
  }
  await writeFile(join(logs, "stdout.log"), `${lines.join("\n")}\n`);

  // the dashboard reads the state from process names, so stand-ins are enough
  const programs = { busy: ["Listener", "Worker"], idle: ["Listener"], stopped: [] }[runner.state];
  for (const program of programs) {
    const argv0 = join(directory, "bin", `Runner.${program}`);
    const child = Bun.spawn(["sleep", "3600"], { argv0 });
    children.push(child);
    if (program === "Listener") await writeFile(join(directory, "pid"), String(child.pid));
  }
}

await mkdir(data, { recursive: true });
await writeFile(join(data, "caches.json"), JSON.stringify(records));
await writeFile(join(data, "github.json"), JSON.stringify({ token: "good", login: "octocat" }));
await writeFile(join(data, "runner-number.json"), String(runners.length));

const server = Bun.spawn(["bun", "run", join(import.meta.dir, "../src/index.ts")], {
  env: {
    ...process.env,
    // keeps the real runners of this machine out
    HOME: root,
    RUNNERS_DIR: runnersDirectory,
    DATA_DIR: data,
    GITHUB_API_URL: gitHub.address,
    PORT: process.env.PORT ?? "43111",
  },
  stdout: "inherit",
  stderr: "inherit",
});

async function stop() {
  for (const child of [server, ...children]) child.kill();
  // the ones that were added or restarted meanwhile
  for (const name of await readdir(runnersDirectory)) {
    const pid = await readFile(join(runnersDirectory, name, "pid"), "utf8").catch(() => "");
    try {
      if (pid) process.kill(Number(pid));
    } catch {
      // has ended already
    }
  }
  await rm(root, { recursive: true, force: true });
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
await server.exited;
await stop();

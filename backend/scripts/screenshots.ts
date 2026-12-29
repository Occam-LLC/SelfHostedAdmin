/**
 * Retakes the README screenshots from the demo data with a locally installed Chrome.
 * Run `bun run build` first. Set CHROME to the browser's path outside macOS.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const chromePath =
  process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const app = "http://127.0.0.1:43112";
const output = join(import.meta.dir, "../../docs/screenshots");

const shots = [
  { name: "overview", path: "/", locale: "en" },
  { name: "overview.ja", path: "/", locale: "ja" },
  { name: "overview.zh-CN", path: "/", locale: "zh-CN" },
  { name: "overview.ko", path: "/", locale: "ko" },
  { name: "runners", path: "/runners", locale: "en" },
  { name: "runner", path: "/runners/storefront", locale: "en" },
  { name: "insights", path: "/insights", locale: "en" },
  { name: "jobs", path: "/jobs", locale: "en" },
];

const profile = await mkdtemp(join(tmpdir(), "screenshots-"));
const demo = Bun.spawn(["bun", "run", join(import.meta.dir, "demo.ts")], {
  env: { ...process.env, PORT: "43112" },
  stdout: "ignore",
});
const chrome = Bun.spawn(
  [
    chromePath,
    "--headless",
    // Chrome refuses to start as root with its sandbox on
    ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
    "--disable-gpu",
    "--hide-scrollbars",
    "--remote-debugging-port=9340",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stderr: "ignore" },
);
await Bun.sleep(4000);

const targets = (await (await fetch("http://127.0.0.1:9340/json")).json()) as {
  type: string;
  webSocketDebuggerUrl: string;
}[];
const socket = new WebSocket(
  targets.find((target) => target.type === "page")!.webSocketDebuggerUrl,
);
await new Promise((resolve) => socket.addEventListener("open", resolve));

let id = 0;
const pending = new Map<number, (result: { data: string }) => void>();
socket.addEventListener("message", (event) => {
  const message = JSON.parse(String(event.data));
  pending.get(message.id)?.(message.result);
});
const send = (method: string, params = {}) =>
  new Promise<{ data: string }>((resolve) => {
    pending.set(++id, resolve);
    socket.send(JSON.stringify({ id, method, params }));
  });

await send("Emulation.setDeviceMetricsOverride", {
  width: 1440,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false,
});
await send("Page.navigate", { url: app });
await Bun.sleep(1000);

const { runners } = (await (await fetch(`${app}/api/runners`)).json()) as {
  runners: { instances: { currentJob: { id: string } | null }[] }[];
};
const runningJob = runners
  .flatMap(({ instances }) => instances)
  .find((instance) => instance.currentJob)!.currentJob!.id;

for (const { name, path, locale } of [
  ...shots,
  { name: "job", path: `/jobs/${runningJob}`, locale: "en" },
]) {
  await send("Runtime.evaluate", {
    expression: `localStorage.setItem("locale", "${locale}"); localStorage.setItem("sidebar", "1")`,
  });
  await send("Page.navigate", { url: `${app}${path}` });
  await Bun.sleep(3000);
  const { data } = await send("Page.captureScreenshot");
  await Bun.write(join(output, `${name}.png`), Buffer.from(data, "base64"));
}

chrome.kill();
demo.kill();
await Promise.all([chrome.exited, demo.exited]);
await rm(profile, { recursive: true, force: true });
process.exit(0);

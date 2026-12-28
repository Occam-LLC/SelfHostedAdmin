import { join, relative } from "node:path";
import { Hono } from "hono";
import { serveStatic } from "hono/bun";
import { env } from "./lib/env";
import { api } from "./routes";
import { watchCaches } from "./services/caches/watchCaches";

const dist = relative(process.cwd(), join(import.meta.dir, "../../frontend/dist")) || ".";

const app = new Hono();
app.route("/", api);
app.get("*", serveStatic({ root: dist }));
// client-side routes all load the same document
app.get("*", serveStatic({ path: join(dist, "index.html") }));

void watchCaches(env.RUNNERS_ROOT, new AbortController().signal);

export default {
  // the API has no authentication, so it is reachable from this machine only
  hostname: "127.0.0.1",
  port: env.PORT,
  // measuring disk usage can outlast the default of 10 seconds
  idleTimeout: 120,
  fetch: app.fetch,
};

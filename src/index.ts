import { Hono } from "hono";

const app = new Hono();

app.get("/api/health", (c) => c.json({ ok: true, service: "SelfHostedAdmin" }));

app.get("/", (c) =>
  c.html(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>SelfHostedAdmin</title></head>
<body>
<h1>SelfHostedAdmin</h1>
<p>Web admin dashboard for GitHub self-hosted runners. Early development — see DESIGN.md.</p>
</body>
</html>`)
);

const port = Number(process.env.PORT ?? 43110);

export default {
  port,
  fetch: app.fetch,
};

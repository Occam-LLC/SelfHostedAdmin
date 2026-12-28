import { basename } from "node:path";
import { createRoute, RouteHandler, z } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { streamSSE } from "hono/streaming";
import { env } from "../lib/env";
import { findRunnerDirectories } from "../repositories/runnerFiles";
import { RunnerIdParamSchema } from "../schemas/runner";
import { followJobLog } from "../services/runners/followJobLog";

const READ_INTERVAL_MS = 500;
// Bun drops a connection that stays silent for 10 seconds
const PING_EVERY_READS = 10;

export const streamRunnerLogRoute = createRoute({
  method: "get",
  path: "/{runnerId}/log",
  operationId: "streamRunnerLog",
  tags: ["Runners"],
  summary: "Stream the log of the job a runner is running",
  request: { params: RunnerIdParamSchema },
  responses: {
    200: {
      description: "Server-sent events: `job` when a job starts, `log` with appended text",
      content: { "text/event-stream": { schema: z.string().openapi("LogStream") } },
    },
    404: { description: "No runner has this id" },
  },
});

export const streamRunnerLogHandler: RouteHandler<typeof streamRunnerLogRoute> = async (c) => {
  const { runnerId } = c.req.valid("param");
  const directories = await findRunnerDirectories(env.RUNNERS_ROOT);
  const directory = new Map(directories.map((path) => [basename(path), path])).get(runnerId);
  if (!directory) throw new HTTPException(404, { message: "runner not found" });

  return streamSSE(c, async (stream) => {
    const log = followJobLog(directory);
    try {
      for (let count = 0; !stream.aborted; count++) {
        const { previousText, jobRecordId, text } = await log.read();
        // data is JSON so that line breaks survive the event framing
        const send = (event: string, data: string) =>
          stream.writeSSE({ event, data: JSON.stringify(data) });
        if (previousText) await send("log", previousText);
        if (jobRecordId) await send("job", jobRecordId);
        if (text) await send("log", text);
        if (count % PING_EVERY_READS === 0) await send("ping", "");
        await stream.sleep(READ_INTERVAL_MS);
      }
    } finally {
      await log.close();
    }
  });
};

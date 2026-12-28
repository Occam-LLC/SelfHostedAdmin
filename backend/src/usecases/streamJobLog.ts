import { createRoute, RouteHandler, z } from "@hono/zod-openapi";
import { streamSSE } from "hono/streaming";
import { listCommandLines } from "../gateways/processes";
import { env } from "../lib/env";
import { findSavedLogPages } from "../repositories/jobLogs";
import { findRunnerDirectories } from "../repositories/runnerFiles";
import { JobIdParamSchema } from "../schemas/job";
import { findLastLines } from "../services/jobs/findLastLines";
import { isJobRunning } from "../services/jobs/readJobDetail";
import { createLogTail } from "../services/runners/createLogTail";

const READ_INTERVAL_MS = 500;
// a silent connection would be dropped
const PING_EVERY_READS = 10;
const CHECK_EVERY_READS = 4;
// what the page keeps
const LINES = 5000;

export const streamJobLogRoute = createRoute({
  method: "get",
  path: "/{jobId}/log/stream",
  operationId: "streamJobLog",
  tags: ["Jobs"],
  summary: "Stream the recorded log of a job, and what is added while it runs",
  request: { params: JobIdParamSchema },
  responses: {
    200: {
      description:
        "Server-sent events: `start`, then `log` with the last 5,000 lines and appended text, and `end` once the job is over",
      content: { "text/event-stream": { schema: z.string().openapi("LogStream") } },
    },
  },
});

export const streamJobLogHandler: RouteHandler<typeof streamJobLogRoute> = async (c) => {
  const { jobId } = c.req.valid("param");
  return streamSSE(c, async (stream) => {
    // a log can be hundreds of megabytes, which nobody reads here
    const positions = await findLastLines(await findSavedLogPages(jobId), LINES);
    const log = createLogTail(() => findSavedLogPages(jobId), { positions });
    // data is JSON so that line breaks survive the event framing
    const send = (event: string, data: string) =>
      stream.writeSSE({ event, data: JSON.stringify(data) });
    const isRunning = async () =>
      isJobRunning(await findRunnerDirectories(env.RUNNERS_ROOT), jobId, await listCommandLines());
    let silentReads = 0;
    try {
      await send("start", "");
      for (let count = 1; !stream.aborted; count++) {
        const text = await log.read();
        if (text) await send("log", text);
        silentReads = text ? 0 : silentReads + 1;
        if (silentReads >= CHECK_EVERY_READS && count % CHECK_EVERY_READS === 0) {
          if (!(await isRunning())) {
            // the last lines may just be being saved
            await stream.sleep(2 * READ_INTERVAL_MS);
            const last = await log.read();
            if (last) await send("log", last);
            await send("end", "");
            break;
          }
        }
        if (count % PING_EVERY_READS === 0) await send("ping", "");
        await stream.sleep(READ_INTERVAL_MS);
      }
    } finally {
      await log.close();
    }
  });
};

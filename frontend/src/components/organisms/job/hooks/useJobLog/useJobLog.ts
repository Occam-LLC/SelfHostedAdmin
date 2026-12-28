import { useEffect, useState } from "react";
import { getStreamJobLogUrl } from "@generated/api";
import { appendLog } from "@utils/appendLog";

/** Follows the recorded log of one job. Mount it anew for another job. */
export function useJobLog(jobId: string) {
  const [log, setLog] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const source = new EventSource(getStreamJobLogUrl(jobId));
    // also sent after a reconnection, when the server starts the log over
    source.addEventListener("start", () => {
      setLog("");
      setFailed(false);
    });
    source.addEventListener("error", () => setFailed(true));
    source.addEventListener("log", (event) => {
      const text: string = JSON.parse(event.data);
      setLog((current) => appendLog(current, text));
    });
    // without this the browser would connect again
    source.addEventListener("end", () => source.close());
    return () => source.close();
  }, [jobId]);

  return { log, failed };
}

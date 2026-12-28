import { useEffect, useState } from "react";
import { getStreamRunnerLogUrl } from "@generated/api";
import { appendLog } from "@utils/appendLog";

/** Follows a runner's job log. The text of a finished job stays until the next one starts. */
export function useRunnerLog(runnerId: string) {
  const [state, setState] = useState({ runnerId, log: "" });

  useEffect(() => {
    const source = new EventSource(getStreamRunnerLogUrl(runnerId));
    // also sent after a reconnection, when the server starts the log over
    source.addEventListener("job", () => setState({ runnerId, log: "" }));
    source.addEventListener("log", (event) => {
      const text: string = JSON.parse(event.data);
      setState((current) => ({
        runnerId,
        log: appendLog(new Map([[current.runnerId, current.log]]).get(runnerId) ?? "", text),
      }));
    });
    return () => source.close();
  }, [runnerId]);

  return new Map([[state.runnerId, state.log]]).get(runnerId) ?? "";
}

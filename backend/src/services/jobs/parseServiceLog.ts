import { JobResult } from "../../schemas/job";

const results: Record<string, JobResult> = {
  Succeeded: JobResult.Succeeded,
  Failed: JobResult.Failed,
  Canceled: JobResult.Canceled,
};

/** Pairs the start and completion lines of a runner's console output. A runner runs one job at a time. */
export function parseServiceLog(text: string) {
  const line =
    /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)Z: (?:Running job: (.+)|Job .+ completed with result: (\w+))$/gm;
  const jobs: {
    name: string;
    result: JobResult;
    startedAt: string;
    completedAt: string | null;
  }[] = [];
  let open = false;

  for (const [, date, time, name, result] of text.matchAll(line)) {
    const at = `${date}T${time}Z`;
    const last = jobs.at(-1);
    if (name) {
      // a job with no completion line was cut off, so only the newest can still be running
      if (open && last) last.result = JobResult.Unknown;
      jobs.push({ name, result: JobResult.Running, startedAt: at, completedAt: null });
      open = true;
    } else if (open && last && result) {
      jobs[jobs.length - 1] = {
        ...last,
        result: results[result] ?? JobResult.Unknown,
        completedAt: at,
      };
      open = false;
    }
  }
  return jobs;
}

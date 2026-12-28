import { JobSchema } from "../../schemas/runner";

/**
 * Extracts the job a worker log belongs to.
 * The log format is internal to the runner, so anything unrecognized yields undefined.
 */
export function parseWorkerLog(fileName: string, text: string) {
  // context entries are pairs of `"k": name` and `"v": value`
  const context = (key: string) =>
    text.match(new RegExp(`"k": "${key}",\\s*"v": ("(?:[^"\\\\]|\\\\.)*"|[0-9.]+)`))?.[1];
  const json = (value: string | undefined) => (value ? JSON.parse(value) : undefined);
  const time = fileName.match(/^Worker_(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)-utc\.log$/);

  const steps = [...text.matchAll(/StepsRunner\] Processing step: DisplayName='(.*)'/g)];

  const job = JobSchema.safeParse({
    name: json(text.match(/"jobDisplayName": ("(?:[^"\\]|\\.)*")/)?.[1]),
    repository: json(context("repository")),
    workflow: json(context("workflow")),
    runId: json(context("run_id")),
    // check_run_id is the job id of the REST API
    jobId: json(context("check_run_id")),
    startedAt: time && `${time[1]}-${time[2]}-${time[3]}T${time[4]}:${time[5]}:${time[6]}Z`,
    currentStep: steps.at(-1)?.[1] ?? null,
    stepCount: steps.length,
  });
  return job.success ? job.data : undefined;
}

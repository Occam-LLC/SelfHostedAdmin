import { Step, StepResult } from "../../schemas/runner";

const results: Record<string, StepResult> = {
  Succeeded: StepResult.Succeeded,
  SucceededWithIssues: StepResult.Succeeded,
  Failed: StepResult.Failed,
  Canceled: StepResult.Canceled,
  Skipped: StepResult.Skipped,
};

/** Lists the steps a worker log has reached, in order. The runner does not log the ones to come. */
export function parseSteps(text: string) {
  const line =
    /^\[(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)Z \w+ +StepsRunner\] (?:Processing step: DisplayName='(.*)'|(?:Update|No need for updating) job result with current step result '(\w*)'\.)/gm;
  const steps: Step[] = [];
  for (const [, date, time, name, result] of text.matchAll(line)) {
    const at = `${date}T${time}Z`;
    const last = steps.at(-1);
    if (name !== undefined) {
      steps.push({ name, result: StepResult.Running, startedAt: at, completedAt: null });
    } else if (last) {
      last.result = results[result ?? ""] ?? StepResult.Unknown;
      last.completedAt = at;
    }
  }
  return steps;
}

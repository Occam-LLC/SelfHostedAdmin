import { useI18n } from "@i18n";
import { LogView } from "@components/atoms/LogView";
import { useRunnerLog } from "../hooks/useRunnerLog";

interface RunnerLogProps {
  runnerId: string;
}

/** The live log of the job a runner is running. */
export function RunnerLog({ runnerId }: RunnerLogProps) {
  const log = useRunnerLog(runnerId);
  const { t } = useI18n();
  return <LogView text={log || t.runner.waitingForLog} />;
}

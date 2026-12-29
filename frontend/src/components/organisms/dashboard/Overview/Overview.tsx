import { Text } from "@components/atoms/Text";
import { JobSummary, RunningJobs } from "@components/organisms/job";
import { RunnerOverview } from "@components/organisms/runner";
import { useI18n } from "@i18n";
import { Period } from "@utils/jobStats";
import { AlertList } from "../AlertList";
import { DataGate } from "../DataGate";

/** What is wrong, what is running, and how the last day went. */
export function Overview() {
  const { t } = useI18n();
  return (
    <DataGate>
      {({ runners, jobs, now }) => (
        <>
          <AlertList runners={runners} jobs={jobs} now={now} />
          <RunningJobs runners={runners} jobs={jobs} now={now} />
          <RunnerOverview runners={runners} />
          <Text size="lg">{t.stats.heading}</Text>
          <JobSummary jobs={jobs} filter={{ period: Period.Day, runnerId: null }} now={now} />
        </>
      )}
    </DataGate>
  );
}

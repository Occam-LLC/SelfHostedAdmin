import { useI18n } from "@i18n";
import { Text } from "@components/atoms/Text";
import { JobChart, JobHistory, JobSummary } from "@components/organisms/job";
import { RunnerList } from "@components/organisms/runner";
import { JobResult } from "@generated/api";
import { Period, periodStart } from "@utils/jobStats";
import { AlertList } from "../AlertList";
import { DataGate } from "../DataGate";

/** What is wrong, what is running, and how the last day went. */
export function Overview() {
  const { t } = useI18n();
  return (
    <DataGate>
      {({ runners, jobs, now }) => {
        const from = periodStart(Period.Day, now);
        const today = jobs.filter((job) => Date.parse(job.startedAt) >= from);
        const failures = jobs.filter((job) => job.result === JobResult.FAILED).slice(0, 5);
        return (
          <>
            <AlertList runners={runners} jobs={jobs} now={now} />
            <RunnerList runners={runners} jobs={jobs} now={now} />
            <Text size="lg">{t.stats.heading}</Text>
            <JobSummary jobs={today} runners={runners.length} from={from} now={now} />
            <JobChart jobs={today} period={Period.Day} now={now} />
            <JobHistory title={t.table.recentFailures} jobs={failures} now={now} />
          </>
        );
      }}
    </DataGate>
  );
}

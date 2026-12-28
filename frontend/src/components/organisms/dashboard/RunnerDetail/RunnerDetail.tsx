import { useI18n } from "@i18n";
import { Grid } from "@components/atoms/Grid";
import { Text } from "@components/atoms/Text";
import { JobHistory, JobTypeTable } from "@components/organisms/job";
import { JobProgress, RunnerList, RunnerLog } from "@components/organisms/runner";
import { DataGate } from "../DataGate";

interface RunnerDetailProps {
  runnerId: string;
}

/** One runner: the job it runs, its live log and track record. */
export function RunnerDetail({ runnerId }: RunnerDetailProps) {
  const { t } = useI18n();
  return (
    <DataGate>
      {({ runners, jobs, now }) => {
        const wanted = new Set([runnerId]);
        const selected = runners.filter((runner) => wanted.has(runner.id));
        const own = jobs.filter((job) => wanted.has(job.runnerId));
        if (selected.length === 0) return <Text color="muted">{t.state.noRunners}</Text>;
        return (
          <>
            <Grid min="card">
              <RunnerList runners={selected} jobs={own} now={now} />
            </Grid>
            {selected.map(
              ({ id, currentJob }) =>
                currentJob && <JobProgress key={id} job={currentJob} now={now} />,
            )}
            <RunnerLog runnerId={runnerId} />
            <JobTypeTable jobs={own} now={now} />
            <JobHistory title={t.table.runHistory} jobs={own} now={now} />
          </>
        );
      }}
    </DataGate>
  );
}

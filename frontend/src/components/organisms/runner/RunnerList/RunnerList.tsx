import { useI18n } from "@i18n";
import { CardLink } from "@components/atoms/CardLink";
import { Grid } from "@components/atoms/Grid";
import { Text } from "@components/atoms/Text";
import { JobRecord, Runner } from "@generated/api";
import { RunnerCard } from "../RunnerCard";

interface RunnerListProps {
  runners: Runner[];
  jobs: JobRecord[];
  now: number;
}

/** Every runner on this machine. */
export function RunnerList({ runners, jobs, now }: RunnerListProps) {
  const { t } = useI18n();
  if (runners.length === 0) return <Text color="muted">{t.state.noRunners}</Text>;
  const byRunner = Map.groupBy(jobs, (job) => job.runnerId);

  return (
    <Grid min="card">
      {runners.map((runner) => (
        <CardLink key={runner.id} href={`/runners/${encodeURIComponent(runner.id)}`}>
          <RunnerCard runner={runner} jobs={byRunner.get(runner.id) ?? []} now={now} />
        </CardLink>
      ))}
    </Grid>
  );
}

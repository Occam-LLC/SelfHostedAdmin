import { Grid } from "@components/atoms/Grid";
import { Stat } from "@components/atoms/Stat";
import { JobRecord } from "@generated/api";
import { useI18n } from "@i18n";
import { formatDuration, formatPercent } from "@utils/format";
import { summarize, utilization } from "@utils/jobStats";

interface JobSummaryProps {
  jobs: JobRecord[];
  runners: number;
  from: number;
  now: number;
}

/** Headline numbers of the selected period. */
export function JobSummary({ jobs, runners, from, now }: JobSummaryProps) {
  const { t } = useI18n();
  const stats = summarize(jobs, now);
  return (
    <Grid min="tile">
      <Stat
        label={t.stats.jobs}
        value={String(stats.total)}
        note={t.stats.canceled(stats.canceled)}
      />
      <Stat
        label={t.stats.successRate}
        value={formatPercent(stats.successRate)}
        note={t.stats.succeeded(stats.succeeded)}
      />
      <Stat label={t.stats.failed} value={String(stats.failed)} />
      <Stat label={t.stats.totalTime} value={formatDuration(stats.totalMs, t.duration)} />
      <Stat
        label={t.stats.medianTime}
        value={formatDuration(stats.medianMs, t.duration)}
        note={t.stats.longest(formatDuration(stats.maxMs, t.duration))}
      />
      <Stat
        label={t.stats.utilization}
        value={formatPercent(utilization(jobs, runners, from, now))}
      />
    </Grid>
  );
}

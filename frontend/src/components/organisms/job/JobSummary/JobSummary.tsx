import { Grid } from "@components/atoms/Grid";
import { Stat } from "@components/atoms/Stat";
import { JobRecord, JobResult } from "@generated/api";
import { useI18n } from "@i18n";
import { formatDuration, formatPercent } from "@utils/format";
import { filterJobs, insightsHref, JobFilter, jobsHref } from "@utils/jobFilter";
import { periodStart, RunnerPresence, summarize, utilization } from "@utils/jobStats";

interface JobSummaryProps {
  jobs: JobRecord[];
  filter: Pick<JobFilter, "period" | "runnerId">;
  /** The runners the jobs could run on. Leave them out for the counts alone. */
  runners?: RunnerPresence[];
  now: number;
}

/** Headline numbers of the jobs that match. Each count opens the list of the jobs it counts. */
export function JobSummary({ jobs, filter, runners, now }: JobSummaryProps) {
  const { t } = useI18n();
  const matched = filterJobs(jobs, filter, now);
  const stats = summarize(matched, now);
  return (
    <Grid min="tile">
      <Stat
        label={t.stats.jobs}
        value={String(stats.total)}
        note={t.stats.canceled(stats.canceled)}
        href={jobsHref(filter)}
      />
      <Stat
        label={t.stats.successRate}
        value={formatPercent(stats.successRate)}
        note={t.stats.succeeded(stats.succeeded)}
        // the insights themselves have nothing further to open
        href={runners === undefined ? insightsHref(filter) : undefined}
      />
      <Stat
        label={t.stats.failed}
        value={String(stats.failed)}
        href={jobsHref({ ...filter, result: JobResult.FAILED })}
      />
      {runners !== undefined && (
        <>
          <Stat label={t.stats.totalTime} value={formatDuration(stats.totalMs, t.duration)} />
          <Stat
            label={t.stats.medianTime}
            value={formatDuration(stats.medianMs, t.duration)}
            note={t.stats.longest(formatDuration(stats.maxMs, t.duration))}
          />
          <Stat
            label={t.stats.utilization}
            value={formatPercent(
              utilization(matched, runners, periodStart(filter.period, now), now),
            )}
          />
        </>
      )}
    </Grid>
  );
}

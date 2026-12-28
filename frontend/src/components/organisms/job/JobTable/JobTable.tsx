import { Link } from "wouter";
import { Badge } from "@components/atoms/Badge";
import { LinkRow } from "@components/atoms/LinkRow";
import { Table } from "@components/atoms/Table";
import { Text } from "@components/atoms/Text";
import { jobResults } from "@configs/jobResults";
import { JobRecord, JobResult, Runner } from "@generated/api";
import { useI18n } from "@i18n";
import { formatDateTime, formatDuration } from "@utils/format";
import { jobHref, runnerHref } from "@utils/jobFilter";
import { durationOf } from "@utils/jobStats";
import { CacheSummary } from "../CacheSummary";

interface JobTableProps {
  jobs: JobRecord[];
  runners: Runner[];
  now: number;
}

/** One line per job, each opening the job. */
export function JobTable({ jobs, runners, now }: JobTableProps) {
  const { locale, t } = useI18n();
  const names = new Map(runners.map((runner) => [runner.id, runner.name]));
  if (jobs.length === 0) return <Text color="muted">{t.state.noJobs}</Text>;
  return (
    <Table>
      <thead>
        <tr>
          <th>{t.table.result}</th>
          <th>{t.table.job}</th>
          <th>{t.table.repository}</th>
          <th>{t.table.runner}</th>
          <th>{t.table.started}</th>
          <th>{t.table.duration}</th>
          <th>{t.cache.heading}</th>
        </tr>
      </thead>
      <tbody>
        {jobs.map((job) => {
          const title = `${job.workflow ?? "—"} / ${job.name}`;
          const href = job.id && jobHref(job.id);
          return (
            <LinkRow key={`${job.runnerId} ${job.startedAt} ${job.id}`} href={href}>
              <td>
                <Badge color={jobResults[job.result].color}>{t.jobResult[job.result]}</Badge>
              </td>
              <td>{href ? <Link href={href}>{title}</Link> : title}</td>
              <td>{job.repository ?? "—"}</td>
              <td>
                <Link href={runnerHref(job.runnerId)}>
                  {names.get(job.runnerId) ?? job.runnerId}
                </Link>
              </td>
              <td>{formatDateTime(Date.parse(job.startedAt), locale)}</td>
              <td>
                {job.completedAt || job.result === JobResult.RUNNING
                  ? formatDuration(durationOf(job, now), t.duration)
                  : "—"}
              </td>
              <td>
                <CacheSummary caches={job.caches} />
              </td>
            </LinkRow>
          );
        })}
      </tbody>
    </Table>
  );
}

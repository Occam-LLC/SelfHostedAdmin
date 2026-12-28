import { Badge } from "@components/atoms/Badge";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Table } from "@components/atoms/Table";
import { Text } from "@components/atoms/Text";
import { jobResults } from "@configs/jobResults";
import { JobRecord, JobResult } from "@generated/api";
import { useI18n } from "@i18n";
import { formatDateTime, formatDuration } from "@utils/format";
import { durationOf } from "@utils/jobStats";
import { CacheSummary } from "../CacheSummary";

interface JobHistoryProps {
  jobs: JobRecord[];
  now: number;
  title: string;
}

/** The newest jobs, each linked to its run on GitHub. */
export function JobHistory({ jobs, now, title }: JobHistoryProps) {
  const { locale, t } = useI18n();
  return (
    <Card>
      <Col gap="md">
        <Text size="lg">{title}</Text>
        {jobs.length === 0 && <Text color="muted">{t.state.noJobs}</Text>}
        {jobs.length > 0 && (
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
                <th />
              </tr>
            </thead>
            <tbody>
              {jobs.slice(0, 200).map((job) => (
                <tr key={`${job.runnerId} ${job.startedAt}`}>
                  <td>
                    <Badge color={jobResults[job.result].color}>{t.jobResult[job.result]}</Badge>
                  </td>
                  <td>{`${job.workflow ?? "—"} / ${job.name}`}</td>
                  <td>{job.repository ?? "—"}</td>
                  <td>{job.runnerId}</td>
                  <td>{formatDateTime(Date.parse(job.startedAt), locale)}</td>
                  <td>
                    {job.completedAt || job.result === JobResult.RUNNING
                      ? formatDuration(durationOf(job, now), t.duration)
                      : "—"}
                  </td>
                  <td>
                    <CacheSummary caches={job.caches} />
                  </td>
                  <td>
                    {job.runUrl ? (
                      <a href={job.runUrl} target="_blank" rel="noreferrer">
                        GitHub
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Col>
    </Card>
  );
}

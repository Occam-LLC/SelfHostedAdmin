import { Link } from "wouter";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { LinkRow } from "@components/atoms/LinkRow";
import { Table } from "@components/atoms/Table";
import { Text } from "@components/atoms/Text";
import { JobRecord, Runner, RunnerStatus } from "@generated/api";
import { useI18n } from "@i18n";
import { formatDuration } from "@utils/format";
import { formatElapsed } from "@utils/formatElapsed";
import { jobHref, runnerHref } from "@utils/jobFilter";
import { usualDuration } from "@utils/jobStats";

interface RunningJobsProps {
  runners: Runner[];
  /** The whole history, to tell how long each job usually takes. */
  jobs: JobRecord[];
  now: number;
}

/** What each of the given runners is running, one line per job. */
export function RunningJobs({ runners, jobs, now }: RunningJobsProps) {
  const { t } = useI18n();
  const busy = runners.filter((runner) => runner.status === RunnerStatus.BUSY);
  return (
    <Card>
      <Col gap="md">
        <Text size="lg">{t.running.heading}</Text>
        {busy.length === 0 && <Text color="muted">{t.running.none}</Text>}
        {busy.length > 0 && (
          <Table>
            <thead>
              <tr>
                <th>{t.table.job}</th>
                <th>{t.table.runner}</th>
                <th>{t.running.step}</th>
                <th>{t.running.elapsed}</th>
                <th>{t.running.usual}</th>
              </tr>
            </thead>
            <tbody>
              {busy.map(({ id, name, currentJob: job }) => {
                // the runner has not logged yet what it is starting
                const title = job ? `${job.workflow} / ${job.name}` : t.running.preparing;
                const href = job?.id ? jobHref(job.id) : null;
                return (
                  <LinkRow key={id} href={href}>
                    <td>{href ? <Link href={href}>{title}</Link> : title}</td>
                    <td>
                      <Link href={runnerHref(id)}>{name}</Link>
                    </td>
                    <td>{job?.currentStep ?? "—"}</td>
                    <td>{job ? formatElapsed(Date.parse(job.startedAt), now) : "—"}</td>
                    <td>{formatDuration(job && usualDuration(jobs, job, now), t.duration)}</td>
                  </LinkRow>
                );
              })}
            </tbody>
          </Table>
        )}
      </Col>
    </Card>
  );
}

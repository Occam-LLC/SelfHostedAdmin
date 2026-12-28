import { Link } from "wouter";
import { Badge } from "@components/atoms/Badge";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Grid } from "@components/atoms/Grid";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { JobLog, JobProgress } from "@components/organisms/job";
import { ApiError } from "@configs/apiFetch";
import { jobResults } from "@configs/jobResults";
import { JobResult, useGetJob } from "@generated/api";
import { useI18n } from "@i18n";
import { formatDateTime, formatDuration } from "@utils/format";
import { runnerHref } from "@utils/jobFilter";
import { durationOf, usualDuration } from "@utils/jobStats";
import { DataGate } from "../DataGate";
import { NotFound } from "../NotFound";

interface JobDetailProps {
  jobId: string;
}

const SETTLE_MS = 15_000;

const isMissing = (error: unknown) =>
  // the server answers 400 to an id that cannot exist
  error instanceof ApiError && (error.status === 404 || error.status === 400);

/** One job, running or finished: its steps, its caches and its log. */
export function JobDetail({ jobId }: JobDetailProps) {
  const { locale, t } = useI18n();
  const { data, error } = useGetJob(jobId, {
    query: {
      // the result and the end of the log are known a moment after the job has ended
      refetchInterval: ({ state }) => {
        const completedAt = state.data?.data?.completedAt;
        return completedAt && Date.now() - Date.parse(completedAt) > SETTLE_MS ? false : 3000;
      },
      retry: (count, reason) => !isMissing(reason) && count < 3,
    },
  });
  if (isMissing(error)) return <NotFound list={{ href: "/jobs", name: "jobs" }} />;
  // apiFetch throws on every other status
  if (data?.status !== 200) {
    return <Text color="muted">{error ? t.state.loadFailed : t.state.loading}</Text>;
  }
  const job = data.data;

  return (
    <DataGate>
      {({ runners, jobs, now }) => {
        const names = new Map(runners.map((runner) => [runner.id, runner.name]));
        const facts = [
          { label: t.table.repository, value: job.repository ?? "—" },
          {
            label: t.table.runner,
            value: (
              <Link href={runnerHref(job.runnerId)}>{names.get(job.runnerId) ?? job.runnerId}</Link>
            ),
          },
          { label: t.table.started, value: formatDateTime(Date.parse(job.startedAt), locale) },
          {
            label: t.table.duration,
            value:
              job.completedAt || job.result === JobResult.RUNNING
                ? formatDuration(durationOf(job, now), t.duration)
                : "—",
          },
          {
            label: t.running.usual,
            value: formatDuration(usualDuration(jobs, job, now), t.duration),
          },
          {
            label: "GitHub",
            value: job.jobUrl ? (
              <a href={job.jobUrl} target="_blank" rel="noreferrer">
                {t.table.openRun}
              </a>
            ) : (
              "—"
            ),
          },
        ];
        return (
          <>
            {error && <Text color="muted">{t.state.stale}</Text>}
            <Card>
              <Col gap="md">
                <Row>
                  <Text size="lg">{`${job.workflow ?? "—"} / ${job.name}`}</Text>
                  <Badge color={jobResults[job.result].color}>{t.jobResult[job.result]}</Badge>
                </Row>
                <Grid min="tile">
                  {facts.map((fact) => (
                    <Col key={fact.label} gap="xs">
                      <Text size="sm" color="muted">
                        {fact.label}
                      </Text>
                      <Text>{fact.value}</Text>
                    </Col>
                  ))}
                </Grid>
              </Col>
            </Card>
            <JobProgress job={job} now={now} />
            <JobLog key={job.id} job={job} />
          </>
        );
      }}
    </DataGate>
  );
}

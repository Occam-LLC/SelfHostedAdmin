import { Link } from "wouter";
import { Badge } from "@components/atoms/Badge";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Grid } from "@components/atoms/Grid";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { HistoryGap, JobTable, RunningJobs } from "@components/organisms/job";
import { Parallelism, RunnerActions } from "@components/organisms/management";
import { StorageBreakdown } from "@components/organisms/runner";
import { runnerStatuses } from "@configs/runnerStatuses";
import { JobResult, RunnerStatus } from "@generated/api";
import { useI18n } from "@i18n";
import { filterJobs, insightsHref, jobsHref } from "@utils/jobFilter";
import { Period } from "@utils/jobStats";
import { DataGate } from "../DataGate";
import { NotFound } from "../NotFound";

interface RunnerDetailProps {
  runnerId: string;
}

const RECENT = 5;

/** One runner itself: its state, its registration and its disk use. Jobs are only linked. */
export function RunnerDetail({ runnerId }: RunnerDetailProps) {
  const { t } = useI18n();
  return (
    <DataGate>
      {({ runners, jobs, now }) => {
        const runner = runners.find(({ id }) => id === runnerId);
        if (!runner) return <NotFound list={{ href: "/runners", name: "runners" }} />;
        const all = { runnerId, period: Period.Month };
        const recent = filterJobs(jobs, all, now)
          .filter((job) => job.result !== JobResult.RUNNING)
          .slice(0, RECENT);
        const facts = [
          {
            label: t.runner.target,
            value: (
              <a href={runner.gitHubUrl} target="_blank" rel="noreferrer">
                {new URL(runner.gitHubUrl).pathname.slice(1)}
              </a>
            ),
          },
          { label: t.runner.version, value: runner.version ?? "—" },
          { label: t.runner.directory, value: runner.directory },
        ];
        return (
          <>
            <Card>
              <Col gap="md">
                <Row>
                  <Text size="lg">{runner.name}</Text>
                  <Badge color={runnerStatuses[runner.status].color}>
                    {t.runnerStatus[runner.status]}
                  </Badge>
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
                <RunnerActions key={runner.id} runner={runner} />
              </Col>
            </Card>
            <Parallelism key={runner.id} runner={runner} runners={runners} />
            {runner.status === RunnerStatus.BUSY && (
              <RunningJobs runners={[runner]} jobs={jobs} now={now} />
            )}
            <StorageBreakdown runnerId={runnerId} />
            <Card>
              <Col gap="md">
                <Row>
                  <Text size="lg">{t.runner.recentJobs}</Text>
                  <Row justify="start" gap="md">
                    <Text size="sm">
                      <Link href={insightsHref(all)}>{t.nav.insights}</Link>
                    </Text>
                    <Text size="sm">
                      <Link href={jobsHref(all)}>{t.runner.allJobs}</Link>
                    </Text>
                  </Row>
                </Row>
                <HistoryGap runners={[runner]} />
                <JobTable jobs={recent} runners={runners} removed={[]} now={now} />
              </Col>
            </Card>
          </>
        );
      }}
    </DataGate>
  );
}

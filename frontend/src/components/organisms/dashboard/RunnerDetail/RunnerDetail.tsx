import { Link } from "wouter";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Grid } from "@components/atoms/Grid";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { HistoryGap, JobTable } from "@components/organisms/job";
import { Parallelism, RunnerActions } from "@components/organisms/management";
import { RunnerStates, StorageBreakdown } from "@components/organisms/runner";
import { JobResult } from "@generated/api";
import { useI18n } from "@i18n";
import { findRunner } from "@utils/findRunner";
import { filterJobs, insightsHref, jobsHref } from "@utils/jobFilter";
import { Period } from "@utils/jobStats";
import { DataGate } from "../DataGate";
import { NotFound } from "../NotFound";

interface RunnerDetailProps {
  runnerId: string;
}

const RECENT = 5;

/** One runner itself: its state, its parallelism, its registration and its disk use. */
export function RunnerDetail({ runnerId }: RunnerDetailProps) {
  const { t } = useI18n();
  return (
    <DataGate>
      {({ runners, jobs, now }) => {
        const runner = findRunner(runners, runnerId);
        if (!runner) return <NotFound list={{ href: "/runners", name: "runners" }} />;
        const all = { runnerId: runner.id, period: Period.Month };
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
          {
            label: t.runner.labels,
            value: runner.customLabels
              ? ["self-hosted", ...runner.customLabels].join(", ")
              : t.runner.labelsUnknown,
          },
        ];
        return (
          <>
            <Card>
              <Col gap="md">
                <Row>
                  <Text size="lg">{runner.name}</Text>
                  <RunnerStates runner={runner} />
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
            <Parallelism key={runner.id} runner={runner} now={now} />
            <StorageBreakdown runnerId={runner.id} />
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

import { Link } from "wouter";
import { Badge } from "@components/atoms/Badge";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { LinkRow } from "@components/atoms/LinkRow";
import { Table } from "@components/atoms/Table";
import { Text } from "@components/atoms/Text";
import { runnerStatuses } from "@configs/runnerStatuses";
import { Runner, RunnerStatus } from "@generated/api";
import { useI18n } from "@i18n";
import { formatBytes, formatDateTime } from "@utils/format";
import { jobHref, runnerHref } from "@utils/jobFilter";
import { useStorage } from "../hooks/useStorage";

interface RunnerTableProps {
  runners: Runner[];
}

/** Every runner on this machine, one line each. */
export function RunnerTable({ runners }: RunnerTableProps) {
  const { locale, t } = useI18n();
  const storage = useStorage();
  if (runners.length === 0) return <Text color="muted">{t.state.noRunners}</Text>;
  return (
    <Card>
      <Col gap="md">
        <Text size="sm" color="muted">
          {storage.measuredAt
            ? t.storage.measuredAt(formatDateTime(Date.parse(storage.measuredAt), locale))
            : storage.failed
              ? t.storage.failed
              : t.storage.measuring}
        </Text>
        <Table>
          <thead>
            <tr>
              <th>{t.runner.name}</th>
              <th>{t.runner.status}</th>
              <th>{t.running.heading}</th>
              <th>{t.runner.target}</th>
              <th>{t.runner.version}</th>
              <th>{t.storage.heading}</th>
            </tr>
          </thead>
          <tbody>
            {runners.map((runner) => {
              const bytes = storage.totalOf(runner.id);
              return (
                <LinkRow key={runner.id} href={runnerHref(runner.id)}>
                  <td>
                    <Link href={runnerHref(runner.id)}>{runner.name}</Link>
                  </td>
                  <td>
                    <Badge color={runnerStatuses[runner.status].color}>
                      {t.runnerStatus[runner.status]}
                    </Badge>
                  </td>
                  <td>
                    <CurrentJob runner={runner} />
                  </td>
                  <td>{new URL(runner.gitHubUrl).pathname.slice(1)}</td>
                  <td>{runner.version ?? "—"}</td>
                  <td>{bytes === null ? "—" : formatBytes(bytes)}</td>
                </LinkRow>
              );
            })}
          </tbody>
        </Table>
      </Col>
    </Card>
  );
}

function CurrentJob({ runner: { status, currentJob: job } }: { runner: Runner }) {
  const { t } = useI18n();
  if (!job) return status === RunnerStatus.BUSY ? t.running.preparing : "—";
  const title = `${job.workflow} / ${job.name}`;
  return job.id ? <Link href={jobHref(job.id)}>{title}</Link> : title;
}

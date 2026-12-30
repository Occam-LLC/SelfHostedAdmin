import { Link } from "wouter";
import { Badge } from "@components/atoms/Badge";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { LinkRow } from "@components/atoms/LinkRow";
import { Table } from "@components/atoms/Table";
import { Text } from "@components/atoms/Text";
import { CreatingRunner, Runner, RunnerStatus } from "@generated/api";
import { useI18n } from "@i18n";
import { formatBytes, formatDateTime } from "@utils/format";
import { instanceLabel } from "@utils/instances";
import { runnerHref } from "@utils/jobFilter";
import { sortRunners } from "@utils/sortRunners";
import { CurrentJob } from "../InstanceTable";
import { RunnerStates } from "../RunnerStates";
import { useStorage } from "../hooks/useStorage";

interface RunnerTableProps {
  runners: Runner[];
  /** Ones that are being added. They have no screen to open yet. */
  creating: CreatingRunner[];
}

const addressOf = (gitHubUrl: string) => new URL(gitHubUrl).pathname.slice(1);

/** Every runner on this machine, one line each. */
export function RunnerTable({ runners, creating }: RunnerTableProps) {
  const { locale, t } = useI18n();
  const storage = useStorage();
  const lines = sortRunners<Runner | CreatingRunner>([...runners, ...creating]);
  if (lines.length === 0) return <Text color="muted">{t.state.noRunners}</Text>;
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
              <th>{t.parallelism.heading}</th>
              <th>{t.runner.status}</th>
              <th>{t.running.heading}</th>
              <th>{t.runner.target}</th>
              <th>{t.storage.heading}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((runner) => {
              if ("operationId" in runner) {
                return <CreatingLine key={runner.operationId} runner={runner} />;
              }
              const bytes = storage.totalOf(runner.id);
              return (
                <LinkRow key={runner.id} href={runnerHref(runner.id)}>
                  <td>
                    <Link href={runnerHref(runner.id)}>{runner.name}</Link>
                  </td>
                  <td>{runner.parallelism}</td>
                  <td>
                    <RunnerStates runner={runner} />
                  </td>
                  <td>
                    <RunningJobLinks runner={runner} />
                  </td>
                  <td>{addressOf(runner.gitHubUrl)}</td>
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

function CreatingLine({ runner }: { runner: CreatingRunner }) {
  const { t } = useI18n();
  return (
    <tr>
      <td>{runner.name}</td>
      <td>{runner.parallelism}</td>
      <td>
        <Badge color={runner.hasFailed ? "bad" : "active"}>
          {runner.hasFailed ? t.operation.failed : t.runner.creating}
        </Badge>
      </td>
      <td>—</td>
      <td>{addressOf(runner.gitHubUrl)}</td>
      <td>—</td>
    </tr>
  );
}

function RunningJobLinks({ runner }: { runner: Runner }) {
  const busy = runner.instances.filter(({ status }) => status === RunnerStatus.BUSY);
  if (busy.length === 0) return "—";
  return (
    <Col gap="xs">
      {busy.map((instance) => (
        <span key={instance.directory}>
          <CurrentJob instance={instance} />
          {` / ${instanceLabel(instance)}`}
        </span>
      ))}
    </Col>
  );
}

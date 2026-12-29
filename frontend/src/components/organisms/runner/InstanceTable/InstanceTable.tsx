import { Link } from "wouter";
import { Badge } from "@components/atoms/Badge";
import { Table } from "@components/atoms/Table";
import { runnerStatuses } from "@configs/runnerStatuses";
import { Instance, Runner, RunnerStatus } from "@generated/api";
import { useI18n } from "@i18n";
import { formatElapsed } from "@utils/formatElapsed";
import { instanceLabel } from "@utils/instances";
import { jobHref } from "@utils/jobFilter";

interface InstanceTableProps {
  runner: Runner;
  now: number;
}

/** The registered runners behind a runner, and which of them has a job. */
export function InstanceTable({ runner, now }: InstanceTableProps) {
  const { t } = useI18n();
  return (
    <Table>
      <thead>
        <tr>
          <th>{t.runner.number}</th>
          <th>{t.runner.status}</th>
          <th>{t.running.heading}</th>
          <th>{t.running.elapsed}</th>
          <th>{t.runner.gitHubName}</th>
          <th>{t.runner.version}</th>
          <th>{t.runner.directory}</th>
        </tr>
      </thead>
      <tbody>
        {runner.instances.map((instance) => (
          <tr key={instance.directory}>
            <td>{instanceLabel(instance)}</td>
            <td>
              <Badge color={runnerStatuses[instance.status].color}>
                {t.runnerStatus[instance.status]}
              </Badge>
            </td>
            <td>
              <CurrentJob instance={instance} />
            </td>
            <td>
              {instance.currentJob
                ? formatElapsed(Date.parse(instance.currentJob.startedAt), now)
                : "—"}
            </td>
            <td>{instance.name}</td>
            <td>{instance.version ?? "—"}</td>
            <td>{instance.directory}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

/** The job an instance has now, as a link to it. */
export function CurrentJob({ instance: { status, currentJob: job } }: { instance: Instance }) {
  const { t } = useI18n();
  // it has not logged yet what it is starting
  if (!job) return status === RunnerStatus.BUSY ? t.running.preparing : "—";
  const title = `${job.workflow} / ${job.name}`;
  return job.id ? <Link href={jobHref(job.id)}>{title}</Link> : title;
}

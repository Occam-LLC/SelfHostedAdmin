import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Table } from "@components/atoms/Table";
import { Text } from "@components/atoms/Text";
import { MachineStatus, StorageUsage } from "@components/organisms/machine";
import { useI18n } from "@i18n";
import { DataGate } from "../DataGate";

/** The load of the machine, the disk space the runners take, and where each runner is installed. */
export function Machine() {
  const { t } = useI18n();
  return (
    <DataGate>
      {({ runners }) => (
        <>
          <MachineStatus />
          <StorageUsage />
          <Card>
            <Col gap="md">
              <Text size="lg">{t.machine.installations}</Text>
              <Table>
                <thead>
                  <tr>
                    <th>{t.machine.name}</th>
                    <th>{t.machine.status}</th>
                    <th>{t.machine.version}</th>
                    <th>{t.machine.target}</th>
                    <th>{t.machine.directory}</th>
                  </tr>
                </thead>
                <tbody>
                  {runners.map((runner) => (
                    <tr key={runner.id}>
                      <td>{runner.name}</td>
                      <td>{t.runnerStatus[runner.status]}</td>
                      <td>{runner.version ?? "—"}</td>
                      <td>
                        <a href={runner.gitHubUrl} target="_blank" rel="noreferrer">
                          {new URL(runner.gitHubUrl).pathname.slice(1)}
                        </a>
                      </td>
                      <td>{runner.directory}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Col>
          </Card>
        </>
      )}
    </DataGate>
  );
}

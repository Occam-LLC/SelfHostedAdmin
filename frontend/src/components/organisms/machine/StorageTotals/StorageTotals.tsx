import { Link } from "wouter";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { LinkRow } from "@components/atoms/LinkRow";
import { Meter } from "@components/atoms/Meter";
import { Row } from "@components/atoms/Row";
import { Table } from "@components/atoms/Table";
import { Text } from "@components/atoms/Text";
import { useStorage } from "@components/organisms/runner";
import { Runner } from "@generated/api";
import { useI18n } from "@i18n";
import { formatBytes, formatDateTime } from "@utils/format";
import { runnerHref } from "@utils/jobFilter";

interface StorageTotalsProps {
  runners: Runner[];
}

/** How much of the disk each runner takes, largest first. Each opens the runner. */
export function StorageTotals({ runners }: StorageTotalsProps) {
  const { locale, t } = useI18n();
  const storage = useStorage();
  const rows = runners
    .map((runner) => ({ ...runner, bytes: storage.totalOf(runner.id) }))
    .toSorted((a, b) => (b.bytes ?? -1) - (a.bytes ?? -1));
  const total = rows.reduce((sum, row) => sum + (row.bytes ?? 0), 0);

  return (
    <Card>
      <Col gap="md">
        <Row>
          <Text size="lg">{t.storage.heading}</Text>
          {storage.measuredAt && (
            <Text size="sm" color="muted">
              {t.storage.total(
                formatBytes(total),
                formatDateTime(Date.parse(storage.measuredAt), locale),
              )}
            </Text>
          )}
        </Row>
        {!storage.items && (
          <Text color="muted">{storage.failed ? t.storage.failed : t.storage.measuring}</Text>
        )}
        {storage.items && (
          <Table>
            <thead>
              <tr>
                <th>{t.table.runner}</th>
                <th>{t.storage.size}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <LinkRow key={row.id} href={runnerHref(row.id)}>
                  <td>
                    <Link href={runnerHref(row.id)}>{row.name}</Link>
                  </td>
                  <td>{row.bytes === null ? "—" : formatBytes(row.bytes)}</td>
                  <td width="50%">
                    <Meter ratio={total ? (row.bytes ?? 0) / total : 0} label={t.storage.share} />
                  </td>
                </LinkRow>
              ))}
            </tbody>
          </Table>
        )}
      </Col>
    </Card>
  );
}

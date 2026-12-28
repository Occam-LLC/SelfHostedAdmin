import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Meter } from "@components/atoms/Meter";
import { Row } from "@components/atoms/Row";
import { Table } from "@components/atoms/Table";
import { Text } from "@components/atoms/Text";
import { useGetStorage } from "@generated/api";
import { useI18n } from "@i18n";
import { formatBytes, formatDateTime } from "@utils/format";

const REFETCH_MS = 10 * 60 * 1000;

/** What the runners' work folders keep on disk, largest first. */
export function StorageUsage() {
  const { locale, t } = useI18n();
  const { data, error } = useGetStorage({ query: { refetchInterval: REFETCH_MS } });
  const items = (data?.data.items ?? []).toSorted((a, b) => b.sizeBytes - a.sizeBytes);
  const total = items.reduce((sum, item) => sum + item.sizeBytes, 0);

  return (
    <Card>
      <Col gap="md">
        <Row>
          <Text size="lg">{t.storage.heading}</Text>
          {data && (
            <Text size="sm" color="muted">
              {t.storage.total(
                formatBytes(total),
                formatDateTime(Date.parse(data.data.measuredAt), locale),
              )}
            </Text>
          )}
        </Row>
        {!data && <Text color="muted">{error ? t.state.loadFailed : t.storage.measuring}</Text>}
        {data && items.length === 0 && <Text color="muted">{t.storage.none}</Text>}
        {items.length > 0 && (
          <Table>
            <thead>
              <tr>
                <th>{t.storage.content}</th>
                <th>{t.table.runner}</th>
                <th>{t.storage.size}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={`${item.runnerId} ${item.kind} ${item.name}`}>
                  <td>
                    {item.name
                      ? `${t.storage.kind[item.kind]}: ${item.name}`
                      : t.storage.kind[item.kind]}
                  </td>
                  <td>{item.runnerId}</td>
                  <td>{formatBytes(item.sizeBytes)}</td>
                  <td width="30%">
                    <Meter ratio={total ? item.sizeBytes / total : 0} label={t.storage.share} />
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

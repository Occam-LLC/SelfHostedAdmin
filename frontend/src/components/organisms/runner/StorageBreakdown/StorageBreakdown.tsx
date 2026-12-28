import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Meter } from "@components/atoms/Meter";
import { Row } from "@components/atoms/Row";
import { Table } from "@components/atoms/Table";
import { Text } from "@components/atoms/Text";
import { useI18n } from "@i18n";
import { formatBytes, formatDateTime } from "@utils/format";
import { useStorage } from "../hooks/useStorage";

interface StorageBreakdownProps {
  runnerId: string;
}

/** What one runner's work folder keeps on disk, largest first. */
export function StorageBreakdown({ runnerId }: StorageBreakdownProps) {
  const { locale, t } = useI18n();
  const storage = useStorage();
  const total = storage.totalOf(runnerId);
  // a runner added since the last measurement has none yet
  const items =
    total === null ? undefined : storage.items?.filter((item) => item.runnerId === runnerId);

  return (
    <Card>
      <Col gap="md">
        <Row>
          <Text size="lg">{t.storage.heading}</Text>
          {storage.measuredAt && total !== null && (
            <Text size="sm" color="muted">
              {t.storage.total(
                formatBytes(total),
                formatDateTime(Date.parse(storage.measuredAt), locale),
              )}
            </Text>
          )}
        </Row>
        {!items && (
          <Text color="muted">{storage.failed ? t.storage.failed : t.storage.measuring}</Text>
        )}
        {items?.length === 0 && <Text color="muted">{t.storage.none}</Text>}
        {items && items.length > 0 && (
          <Table>
            <thead>
              <tr>
                <th>{t.storage.content}</th>
                <th>{t.storage.size}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={`${item.kind} ${item.name}`}>
                  <td>
                    {item.name
                      ? `${t.storage.kind[item.kind]}: ${item.name}`
                      : t.storage.kind[item.kind]}
                  </td>
                  <td>{formatBytes(item.sizeBytes)}</td>
                  <td width="40%">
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

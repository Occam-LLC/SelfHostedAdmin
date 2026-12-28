import { useEffect, useRef, useState } from "react";
import { Badge } from "@components/atoms/Badge";
import { Button } from "@components/atoms/Button";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { ProblemText } from "@components/organisms/management";
import { useGetAppStatus, useListNewCommits, useRestartApp, useUpdateApp } from "@generated/api";
import { useI18n } from "@i18n";
import { formatDateTime } from "@utils/format";

/** The version of SelfHostedAdmin, and the buttons that update and restart it. */
export function AppVersion() {
  const { locale, t } = useI18n();
  const [isRestarting, setRestarting] = useState(false);
  const { data, error, isError } = useGetAppStatus({
    query: { refetchInterval: 2000, retry: false },
  });
  const updates = useListNewCommits({ query: { refetchOnWindowFocus: false, retry: false } });
  const update = useUpdateApp();
  const restart = useRestartApp({ mutation: { onSuccess: () => setRestarting(true) } });
  const app = data?.data;

  // the service was away and is back, perhaps with another version of this page
  const startedAt = useRef<string>(undefined);
  useEffect(() => {
    if (!app) return;
    startedAt.current ??= app.startedAt;
    if (startedAt.current !== app.startedAt) window.location.reload();
  }, [app]);

  if (!app) return <Text color="muted">{error ? t.state.loadFailed : t.state.loading}</Text>;
  const commits = updates.data?.status === 200 ? updates.data.data.commits : undefined;
  const isBusy = app.isUpdating || isRestarting || isError || update.isPending || restart.isPending;
  return (
    <Card>
      <Col gap="md">
        <Row wrap>
          <Text size="lg">SelfHostedAdmin</Text>
          <Row>
            {app.isUpdating && <Badge color="active">{t.app.updating}</Badge>}
            {!app.isUpdating && (isRestarting || isError) && (
              <Badge color="active">{t.app.restarting}</Badge>
            )}
            {app.isRestartable && (
              <Button disabled={isBusy} onClick={() => restart.mutate()}>
                {t.action.restart}
              </Button>
            )}
          </Row>
        </Row>
        <Text size="sm">
          {t.app.current(
            app.current.id,
            formatDateTime(Date.parse(app.current.committedAt), locale),
          )}
        </Text>
        <Text size="sm" color="muted">
          {app.isRestartable ? t.app.restartNote : t.app.notRestartable}
        </Text>
        {!commits && (
          <Text size="sm" color="muted">
            {updates.error ? t.app.checkFailed : t.app.checking}
          </Text>
        )}
        {commits?.length === 0 && <Text size="sm">{t.app.latest}</Text>}
        {commits && commits.length > 0 && (
          <>
            <Row wrap>
              <Text>{t.app.available(commits.length)}</Text>
              {app.isRestartable && (
                <Button kind="primary" disabled={isBusy} onClick={() => update.mutate()}>
                  {t.app.update}
                </Button>
              )}
            </Row>
            {commits.slice(0, 5).map((commit) => (
              <Text key={commit.id} size="sm" color="muted">
                {commit.title}
              </Text>
            ))}
          </>
        )}
        {app.updateError && (
          <>
            <Text size="sm">{t.app.updateFailed}</Text>
            <Text size="sm" color="muted">
              {app.updateError}
            </Text>
          </>
        )}
        <ProblemText error={update.error ?? restart.error} />
      </Col>
    </Card>
  );
}

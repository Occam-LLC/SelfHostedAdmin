import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "wouter";
import { Badge } from "@components/atoms/Badge";
import { Button } from "@components/atoms/Button";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { SegmentedControl } from "@components/atoms/SegmentedControl";
import { Text } from "@components/atoms/Text";
import {
  GitHubApp,
  useDisconnectGitHub,
  useGetGitHubStatus,
  useRemoveGitHubApp,
} from "@generated/api";
import { useI18n } from "@i18n";
import { GitHubAppForm } from "../GitHubAppForm";
import { GitHubTokenForm } from "../GitHubTokenForm";

const Method = { App: "APP", Token: "TOKEN" } as const;
type Method = (typeof Method)[keyof typeof Method];

const readOwner = (gitHubUrl: string) => new URL(gitHubUrl).pathname.split("/")[1] ?? "";

/** What runners are added and removed with on GitHub: GitHub Apps, a token, or both. */
export function GitHubConnection() {
  const { t } = useI18n();
  const client = useQueryClient();
  const [method, setMethod] = useState<Method>(Method.App);
  const [search] = useSearchParams();
  const { data, error } = useGetGitHubStatus({ query: { refetchOnWindowFocus: false } });
  const mutation = { mutation: { onSuccess: () => client.invalidateQueries() } };
  const disconnect = useDisconnectGitHub(mutation);
  const removeApp = useRemoveGitHubApp(mutation);
  const status = data?.data;
  const appError = search.get("gitHubAppError");

  const describeApp = (app: GitHubApp) => {
    if (app.error) return <Badge color="bad">{t.problem[app.error.code]}</Badge>;
    if (app.isInstalled) return <Badge color="ok">{t.gitHub.appConnected}</Badge>;
    return <Badge color="bad">{t.gitHub.appNotInstalled}</Badge>;
  };
  const owners = new Set(status?.apps.map((app) => app.owner.toLowerCase()));
  const suggestions = [...new Set(status?.targets.map((target) => readOwner(target.gitHubUrl)))];

  return (
    <Card>
      <Col gap="md">
        <Text size="lg">{t.gitHub.heading}</Text>
        {!status && <Text color="muted">{error ? t.state.loadFailed : t.state.loading}</Text>}
        {status?.apps.map((app) => (
          <Row key={app.id} wrap>
            <Row wrap justify="start">
              <Text>{app.owner}</Text>
              {describeApp(app)}
            </Row>
            <Row wrap justify="start" gap="md">
              {!app.error && <a href={app.repositoriesUrl}>{t.gitHub.chooseRepositories}</a>}
              <a href={app.settingsUrl}>{t.gitHub.appSettings}</a>
              <Button
                disabled={removeApp.isPending}
                onClick={() => removeApp.mutate({ appId: String(app.id) })}
              >
                {t.gitHub.disconnect}
              </Button>
            </Row>
          </Row>
        ))}
        {status?.login && (
          <Row wrap>
            <Row wrap justify="start">
              <Text>{t.gitHub.token}</Text>
              <Badge color="ok">{t.gitHub.connected(status.login)}</Badge>
            </Row>
            <Button disabled={disconnect.isPending} onClick={() => disconnect.mutate()}>
              {t.gitHub.disconnect}
            </Button>
          </Row>
        )}
        {status?.targets.map((target) => (
          <Row key={target.gitHubUrl} wrap>
            <Text size="sm">{new URL(target.gitHubUrl).pathname.slice(1)}</Text>
            <Badge color={target.error ? "bad" : "ok"}>
              {target.error ? t.problem[target.error.code] : t.gitHub.allowed}
            </Badge>
          </Row>
        ))}
        {status && (
          <>
            <Row justify="start">
              <SegmentedControl
                options={[
                  { value: Method.App, label: t.gitHub.app },
                  { value: Method.Token, label: t.gitHub.token },
                ]}
                value={method}
                onChange={setMethod}
              />
            </Row>
            {appError && method === Method.App && (
              <Text size="sm">
                {t.gitHub.appFailed(
                  t.problem[appError as keyof typeof t.problem] ?? t.problem.FAILED,
                )}
              </Text>
            )}
            {method === Method.App ? (
              <GitHubAppForm
                suggestions={suggestions.filter((owner) => !owners.has(owner.toLowerCase()))}
              />
            ) : (
              <GitHubTokenForm isConnected={Boolean(status.login)} />
            )}
          </>
        )}
      </Col>
    </Card>
  );
}

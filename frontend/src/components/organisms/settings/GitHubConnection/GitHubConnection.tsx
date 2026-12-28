import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "@components/atoms/Badge";
import { Button } from "@components/atoms/Button";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { TextField } from "@components/atoms/TextField";
import { ProblemText } from "@components/organisms/management";
import { useConnectGitHub, useDisconnectGitHub, useGetGitHubStatus } from "@generated/api";
import { useI18n } from "@i18n";

// GitHub fills in its form from these
const newToken = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
  name: "SelfHostedAdmin",
  expires_in: "366",
  administration: "write",
  organization_self_hosted_runners: "write",
})}`;
const newClassicToken = `https://github.com/settings/tokens/new?${new URLSearchParams({
  description: "SelfHostedAdmin",
  scopes: "repo,admin:org",
})}`;

/** The GitHub account runners are added and removed with. */
export function GitHubConnection() {
  const { t } = useI18n();
  const client = useQueryClient();
  const [token, setToken] = useState("");
  const { data, error } = useGetGitHubStatus({ query: { refetchOnWindowFocus: false } });
  const mutation = { mutation: { onSuccess: () => client.invalidateQueries() } };
  const connect = useConnectGitHub(mutation);
  const disconnect = useDisconnectGitHub(mutation);
  const status = data?.data;

  return (
    <Card>
      <Col gap="md">
        <Row wrap>
          <Text size="lg">{t.gitHub.heading}</Text>
          {status?.login && (
            <Row>
              <Badge color="ok">{t.gitHub.connected(status.login)}</Badge>
              <Button disabled={disconnect.isPending} onClick={() => disconnect.mutate()}>
                {t.gitHub.disconnect}
              </Button>
            </Row>
          )}
        </Row>
        {!status && <Text color="muted">{error ? t.state.loadFailed : t.state.loading}</Text>}
        {status?.targets.map((target) => (
          <Row key={target.gitHubUrl} wrap>
            <Text size="sm">{new URL(target.gitHubUrl).pathname.slice(1)}</Text>
            <Badge color={target.error ? "bad" : "ok"}>
              {target.error ? t.problem[target.error.code] : t.gitHub.allowed}
            </Badge>
          </Row>
        ))}
        {status && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              connect.mutate({ data: { token } }, { onSuccess: () => setToken("") });
            }}
          >
            <Col gap="md">
              <Text size="sm" color="muted">
                {status.login ? t.gitHub.replaceNote : t.gitHub.note}
              </Text>
              <Text size="sm" color="muted">
                {t.gitHub.risk}
              </Text>
              <Row justify="start" gap="md" wrap>
                <a href={newToken} target="_blank" rel="noreferrer">
                  {t.gitHub.create}
                </a>
                <a href={newClassicToken} target="_blank" rel="noreferrer">
                  {t.gitHub.createClassic}
                </a>
              </Row>
              <TextField
                label={t.gitHub.token}
                type="password"
                autoComplete="off"
                value={token}
                onChange={setToken}
              />
              <ProblemText error={connect.error} />
              <Row justify="start">
                <Button type="submit" kind="primary" disabled={!token.trim() || connect.isPending}>
                  {status.login ? t.gitHub.replace : t.gitHub.connect}
                </Button>
              </Row>
            </Col>
          </form>
        )}
      </Col>
    </Card>
  );
}

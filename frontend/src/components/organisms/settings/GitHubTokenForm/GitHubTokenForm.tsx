import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@components/atoms/Button";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { TextField } from "@components/atoms/TextField";
import { ProblemText } from "@components/organisms/management";
import { useConnectGitHub } from "@generated/api";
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

/** Connects GitHub with a token the user creates and pastes. */
export function GitHubTokenForm({ isConnected }: { isConnected: boolean }) {
  const { t } = useI18n();
  const client = useQueryClient();
  const [token, setToken] = useState("");
  const connect = useConnectGitHub({
    mutation: {
      onSuccess: () => {
        setToken("");
        return client.invalidateQueries();
      },
    },
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        connect.mutate({ data: { token } });
      }}
    >
      <Col gap="md">
        <Text size="sm" color="muted">
          {isConnected ? t.gitHub.replaceNote : t.gitHub.note}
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
            {isConnected ? t.gitHub.replace : t.gitHub.connect}
          </Button>
        </Row>
      </Col>
    </form>
  );
}

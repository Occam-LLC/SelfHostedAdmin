import { useState } from "react";
import { Button } from "@components/atoms/Button";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { TextField } from "@components/atoms/TextField";
import { ProblemText } from "@components/organisms/management";
import { useCreateGitHubApp } from "@generated/api";
import { useI18n } from "@i18n";

/** Leaves for GitHub's page that creates the app. GitHub takes nothing but a submitted form. */
function openGitHub(action: string, manifest: string) {
  const form = document.createElement("form");
  form.method = "post";
  form.action = action;
  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "manifest";
  input.value = manifest;
  form.append(input);
  document.body.append(form);
  form.submit();
}

/** Connects an account by creating a GitHub App. `suggestions` are accounts that are not connected. */
export function GitHubAppForm({ suggestions }: { suggestions: string[] }) {
  const { t } = useI18n();
  const [owner, setOwner] = useState(suggestions[0] ?? "");
  const create = useCreateGitHubApp({
    mutation: {
      onSuccess: ({ data }) => {
        if ("action" in data) openGitHub(data.action, data.manifest);
      },
    },
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        create.mutate({ data: { owner: owner.trim(), origin: window.location.origin } });
      }}
    >
      <Col gap="md">
        <Text size="sm" color="muted">
          {t.gitHub.appNote}
        </Text>
        <Text size="sm" color="muted">
          {t.gitHub.appRisk}
        </Text>
        <TextField
          label={t.gitHub.owner}
          note={t.gitHub.ownerNote}
          autoComplete="off"
          suggestions={suggestions}
          value={owner}
          onChange={setOwner}
        />
        <ProblemText error={create.error} />
        <Row justify="start">
          <Button
            type="submit"
            kind="primary"
            disabled={!/^[\w-]+$/.test(owner.trim()) || create.isPending || create.isSuccess}
          >
            {t.gitHub.createApp}
          </Button>
        </Row>
      </Col>
    </form>
  );
}

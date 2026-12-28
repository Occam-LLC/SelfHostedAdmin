import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@components/atoms/Button";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { TextField } from "@components/atoms/TextField";
import { useListRepositories } from "@generated/api";
import { useI18n } from "@i18n";
import { isScaling } from "@utils/operations";
import { ProblemText } from "../ProblemText";
import { useManagement } from "../hooks/useManagement";

/** Adds runners for a repository or an organization that has none on this machine yet. */
export function NewRunnerForm() {
  const { t } = useI18n();
  const [, navigate] = useLocation();
  const [address, setAddress] = useState("");
  const [labels, setLabels] = useState("");
  const [parallelism, setParallelism] = useState("1");
  const { management, failed, scale } = useManagement();
  const isConnected = Boolean(management?.isConnected);
  const repositories = useListRepositories({ query: { enabled: isConnected, retry: false } });

  if (!management) {
    return <Text color="muted">{failed ? t.state.loadFailed : t.state.loading}</Text>;
  }
  if (!isConnected) {
    return (
      <Card>
        <Row justify="start" wrap>
          <Text>{t.parallelism.notConnected}</Text>
          <Link href="/settings">{t.gitHub.connect}</Link>
        </Row>
      </Card>
    );
  }

  const path = address
    .trim()
    .replace(/^(https:\/\/)?(github\.com\/)?/, "")
    .replace(/\/$/, "");
  const customLabels = [...new Set(labels.split(/[\s,、]+/).filter(Boolean))];
  const count = Number(parallelism);
  const isValid =
    /^[\w.-]+(\/[\w.-]+)?$/.test(path) &&
    Number.isInteger(count) &&
    count >= 1 &&
    count <= management.maxParallelism;
  const data = {
    gitHubUrl: `https://github.com/${path}`,
    customLabels,
    runnerGroupId: null,
    parallelism: count,
  };
  // the list changes the number of a group that is there already
  const exists = management.groups.some((group) =>
    isScaling(
      {
        ...data,
        id: "",
        kind: "SCALE",
        runnerId: null,
        target: count,
        runnerName: null,
        phase: "CHECKING",
        error: null,
      },
      group,
    ),
  );

  return (
    <Card>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          // the list shows how the installation goes on
          if (isValid && !exists) scale.mutate({ data }, { onSuccess: () => navigate("/runners") });
        }}
      >
        <Col gap="md">
          <Text size="lg">{t.newRunner.heading}</Text>
          <TextField
            label={t.runner.target}
            note={t.newRunner.targetNote}
            placeholder="owner/repository"
            suggestions={(repositories.data?.status === 200
              ? repositories.data.data.repositories
              : []
            ).map((url) => new URL(url).pathname.slice(1))}
            value={address}
            onChange={setAddress}
          />
          <TextField
            label={t.newRunner.labels}
            note={t.newRunner.labelsNote}
            value={labels}
            onChange={setLabels}
          />
          <TextField
            label={t.parallelism.heading}
            note={t.newRunner.parallelismNote(management.maxParallelism)}
            type="number"
            min={1}
            max={management.maxParallelism}
            value={parallelism}
            onChange={setParallelism}
          />
          {exists && (
            <Row justify="start" wrap>
              <Text size="sm">{t.newRunner.exists}</Text>
              <Link href="/runners">{t.nav.runners}</Link>
            </Row>
          )}
          <ProblemText error={scale.error} />
          <Row justify="start">
            <Button type="submit" kind="primary" disabled={!isValid || exists || scale.isPending}>
              {t.newRunner.add}
            </Button>
          </Row>
        </Col>
      </form>
    </Card>
  );
}

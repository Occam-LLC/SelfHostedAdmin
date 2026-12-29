import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@components/atoms/Button";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Stepper } from "@components/atoms/Stepper";
import { Text } from "@components/atoms/Text";
import { TextField } from "@components/atoms/TextField";
import { useListAddresses } from "@generated/api";
import { useI18n } from "@i18n";
import { ProblemText } from "../ProblemText";
import { useManagement } from "../hooks/useManagement";

// what the API accepts at once
const MAX_COUNT = 10;

/** Adds runners for a repository or an organization. */
export function NewRunnerForm() {
  const { t } = useI18n();
  const [, navigate] = useLocation();
  const [address, setAddress] = useState("");
  const [labels, setLabels] = useState("");
  const [count, setCount] = useState(1);
  const { management, failed, add } = useManagement();
  const isConnected = Boolean(management?.isConnected);
  const addresses = useListAddresses({ query: { enabled: isConnected, retry: false } });

  if (!management) {
    return <Text color="muted">{failed ? t.state.loadFailed : t.state.loading}</Text>;
  }
  if (!isConnected) {
    return (
      <Card>
        <Row justify="start" wrap>
          <Text>{t.newRunner.notConnected}</Text>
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
  const isValid = /^[\w.-]+(\/[\w.-]+)?$/.test(path);
  const data = { gitHubUrl: `https://github.com/${path}`, customLabels, count };
  return (
    <Card>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          // the list shows how the installation goes on
          if (isValid) add.mutate({ data }, { onSuccess: () => navigate("/runners") });
        }}
      >
        <Col gap="md">
          <Text size="lg">{t.newRunner.heading}</Text>
          <TextField
            label={t.runner.target}
            note={t.newRunner.targetNote}
            placeholder="owner/repository"
            suggestions={(addresses.data?.status === 200 ? addresses.data.data.addresses : []).map(
              (url) => new URL(url).pathname.slice(1),
            )}
            value={address}
            onChange={setAddress}
          />
          <Row justify="start">
            <Link href="/settings">
              <Text size="sm">{t.newRunner.targetMissing}</Text>
            </Link>
          </Row>
          <TextField
            label={t.newRunner.labels}
            note={t.newRunner.labelsNote}
            value={labels}
            onChange={setLabels}
          />
          <Col gap="xs">
            <Text size="sm" color="muted">
              {t.parallelism.heading}
            </Text>
            <Stepper
              value={count}
              labels={t.parallelism}
              onDecrease={count > 1 && (() => setCount(count - 1))}
              onIncrease={count < MAX_COUNT && (() => setCount(count + 1))}
            />
            <Text size="sm" color="muted">
              {t.newRunner.parallelismNote}
            </Text>
          </Col>
          <ProblemText error={add.error} />
          <Row justify="start">
            <Button type="submit" kind="primary" disabled={!isValid || add.isPending}>
              {t.newRunner.add}
            </Button>
          </Row>
        </Col>
      </form>
    </Card>
  );
}

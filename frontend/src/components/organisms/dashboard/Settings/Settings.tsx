import { Col } from "@components/atoms/Col";
import { AppVersion, GitHubConnection, LanguageChoice } from "@components/organisms/settings";

/** The language, the GitHub account, and the version of SelfHostedAdmin. */
export function Settings() {
  return (
    <Col gap="lg">
      <LanguageChoice />
      <GitHubConnection />
      <AppVersion />
    </Col>
  );
}

import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Select } from "@components/atoms/Select";
import { Text } from "@components/atoms/Text";
import { Locale, locales, useI18n } from "@i18n";

/** The language of the UI. This browser remembers it. */
export function LanguageChoice() {
  const { locale, setLocale, t } = useI18n();
  return (
    <Card>
      <Col gap="md">
        <Text size="lg">{t.nav.language}</Text>
        <Select
          label={t.nav.language}
          value={locale}
          onChange={setLocale}
          options={Object.values(Locale).map((value) => ({ value, label: locales[value].name }))}
        />
      </Col>
    </Card>
  );
}

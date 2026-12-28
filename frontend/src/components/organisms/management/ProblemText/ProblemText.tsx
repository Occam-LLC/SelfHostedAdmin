import { Text } from "@components/atoms/Text";
import { useI18n } from "@i18n";
import { readProblem } from "@utils/operations";

/** Why a request failed. Nothing as long as `error` is null. */
export function ProblemText({ error }: { error: unknown }) {
  const { t } = useI18n();
  if (!error) return null;
  return <Text size="sm">{t.problem[readProblem(error).code]}</Text>;
}

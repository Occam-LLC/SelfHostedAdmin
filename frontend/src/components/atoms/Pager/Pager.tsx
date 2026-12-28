import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import styles from "./Pager.css";

interface PagerProps {
  page: number;
  pages: number;
  labels: { previous: string; next: string };
  onChange: (page: number) => void;
}

/** Steps through the pages of a list. */
export function Pager({ page, pages, labels, onChange }: PagerProps) {
  return (
    <Row justify="center">
      <button
        type="button"
        className={styles.button}
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        {labels.previous}
      </button>
      <Text size="sm">{`${page} / ${pages}`}</Text>
      <button
        type="button"
        className={styles.button}
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
      >
        {labels.next}
      </button>
    </Row>
  );
}

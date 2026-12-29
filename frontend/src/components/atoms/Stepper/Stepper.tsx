import { Button } from "../Button";
import { Row } from "../Row";
import { Text } from "../Text";

interface StepperProps {
  value: number;
  /** What the buttons do, for those who cannot see them. */
  labels: { decrease: string; increase: string };
  /** Left out while the number cannot go down. */
  onDecrease?: (() => void) | false;
  /** Left out while the number cannot go up. */
  onIncrease?: (() => void) | false;
}

/** A number between the buttons that change it by one. */
export function Stepper({ value, labels, onDecrease, onIncrease }: StepperProps) {
  return (
    <Row justify="start">
      <Button aria-label={labels.decrease} disabled={!onDecrease} onClick={onDecrease || undefined}>
        −
      </Button>
      <Text>
        <output>{value}</output>
      </Text>
      <Button aria-label={labels.increase} disabled={!onIncrease} onClick={onIncrease || undefined}>
        +
      </Button>
    </Row>
  );
}

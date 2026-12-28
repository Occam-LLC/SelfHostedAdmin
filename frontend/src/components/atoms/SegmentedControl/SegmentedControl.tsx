import styles from "./SegmentedControl.css";

interface SegmentedControlProps<Value> {
  options: { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
}

/** One choice out of a few, all visible. */
export function SegmentedControl<Value extends PropertyKey>({
  options,
  value,
  onChange,
}: SegmentedControlProps<Value>) {
  return (
    <div className={styles.root}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={Object.is(option.value, value)}
          className={styles.button[Object.is(option.value, value) ? "on" : "off"]}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

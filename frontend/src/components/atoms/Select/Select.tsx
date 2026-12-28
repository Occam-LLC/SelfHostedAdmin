import styles from "./Select.css";

interface SelectProps<Value> {
  label: string;
  options: { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
}

/** One choice out of a list that opens on demand. */
export function Select<Value extends string>({
  label,
  options,
  value,
  onChange,
}: SelectProps<Value>) {
  return (
    <select
      className={styles.root}
      aria-label={label}
      title={label}
      value={value}
      onChange={(event) => {
        const next = options[event.target.selectedIndex];
        if (next) onChange(next.value);
      }}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

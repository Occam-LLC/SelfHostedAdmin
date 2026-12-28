import { ComponentProps, useId } from "react";
import styles from "./TextField.css";

interface TextFieldProps extends Omit<ComponentProps<"input">, "onChange" | "list"> {
  label: string;
  note?: string;
  /** Values to choose from. Others can be typed as well. */
  suggestions?: string[];
  onChange: (value: string) => void;
}

/** A line of text to fill in, with its name above. */
export function TextField({ label, note, suggestions, onChange, ...props }: TextFieldProps) {
  const id = useId();
  return (
    <label className={styles.root}>
      {label}
      <input
        className={styles.input}
        list={suggestions && id}
        onChange={(event) => onChange(event.target.value)}
        {...props}
      />
      {suggestions && (
        <datalist id={id}>
          {suggestions.map((value) => (
            <option key={value} value={value} />
          ))}
        </datalist>
      )}
      {note}
    </label>
  );
}

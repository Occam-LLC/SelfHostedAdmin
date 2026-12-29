import { clsx } from "clsx";
import { ComponentProps, KeyboardEvent, useId, useState } from "react";
import styles from "./TextField.css";

interface TextFieldProps extends Omit<ComponentProps<"input">, "onChange" | "list" | "value"> {
  label: string;
  note?: string;
  value: string;
  /** Values to choose from, listed below the field while it is used. Others can be typed as well. */
  suggestions?: string[];
  onChange: (value: string) => void;
}

/** A line of text to fill in, with its name above. */
export function TextField({ label, note, suggestions = [], ...props }: TextFieldProps) {
  const { value, onChange } = props;
  const id = useId();
  const [isOpen, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const typed = value.trim().toLowerCase();
  // a value that was chosen must not hide the others
  const isChosen = suggestions.some((item) => item.toLowerCase() === typed);
  const shown = suggestions.filter((item) => isChosen || item.toLowerCase().includes(typed));
  const isListShown = isOpen && shown.length > 0;

  const setList = (open: boolean) => {
    setOpen(open);
    setActive(-1);
  };
  const choose = (item: string) => {
    onChange(item);
    setList(false);
  };
  const handleKey = (event: KeyboardEvent) => {
    // the keys belong to the input method while it composes
    if (event.nativeEvent.isComposing || shown.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const isDown = event.key === "ArrowDown";
      const next = isDown ? active + 1 : (active < 0 ? shown.length : active) - 1;
      setActive((next + shown.length) % shown.length);
    }
    const item = isListShown ? shown[active] : undefined;
    if (event.key === "Enter" && item !== undefined) {
      event.preventDefault();
      choose(item);
    }
    if (event.key === "Escape") setList(false);
  };

  return (
    <div className={styles.root}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.field}>
        <input
          {...props}
          id={id}
          className={clsx(styles.input, suggestions.length > 0 && styles.withArrow)}
          onChange={(event) => {
            onChange(event.target.value);
            setList(true);
          }}
          {...(suggestions.length > 0 && {
            role: "combobox",
            autoComplete: "off",
            "aria-expanded": isListShown,
            "aria-controls": `${id}-list`,
            "aria-activedescendant": isListShown && active >= 0 ? `${id}-${active}` : undefined,
            onFocus: () => setList(true),
            onClick: () => setOpen(true),
            onBlur: () => setList(false),
            onKeyDown: handleKey,
          })}
        />
        {isListShown && (
          <ul
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            className={styles.list}
            // the field keeps the focus, also while the list is scrolled
            onMouseDown={(event) => event.preventDefault()}
          >
            {shown.map((item, index) => (
              <li
                key={item}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === active}
                ref={
                  index === active ? (row) => row?.scrollIntoView({ block: "nearest" }) : undefined
                }
                className={styles.option[index === active ? "on" : "off"]}
                onClick={() => choose(item)}
              >
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>
      {note}
    </div>
  );
}

import { clsx } from "clsx";
import { ComponentProps } from "react";
import { theme } from "@configs/theme.css";
import styles from "./Row.css";

interface RowProps extends ComponentProps<"div"> {
  gap?: keyof typeof theme.space;
  justify?: keyof typeof styles.justify;
  /** Lets children that do not fit go to the next line. */
  wrap?: boolean;
}

/** Lays its children out in a row. */
export function Row({
  gap = "sm",
  justify = "between",
  wrap = false,
  className,
  ...props
}: RowProps) {
  return (
    <div
      className={clsx(
        styles.root,
        styles.gap[gap],
        styles.justify[justify],
        wrap && styles.wrap,
        className,
      )}
      {...props}
    />
  );
}

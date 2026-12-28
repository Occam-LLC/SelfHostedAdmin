import { clsx } from "clsx";
import { ComponentProps } from "react";
import { theme } from "@configs/theme.css";
import styles from "./Row.css";

interface RowProps extends ComponentProps<"div"> {
  gap?: keyof typeof theme.space;
  justify?: keyof typeof styles.justify;
}

/** Lays its children out in a row. */
export function Row({ gap = "sm", justify = "between", className, ...props }: RowProps) {
  return (
    <div
      className={clsx(styles.root, styles.gap[gap], styles.justify[justify], className)}
      {...props}
    />
  );
}

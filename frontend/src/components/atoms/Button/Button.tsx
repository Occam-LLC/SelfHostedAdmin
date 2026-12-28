import { clsx } from "clsx";
import { ComponentProps } from "react";
import styles from "./Button.css";

interface ButtonProps extends ComponentProps<"button"> {
  kind?: keyof typeof styles.kind;
}

/** Does something when it is pressed. */
export function Button({ kind = "normal", className, ...props }: ButtonProps) {
  return <button type="button" className={clsx(styles.kind[kind], className)} {...props} />;
}

import { clsx } from "clsx";
import { ComponentProps } from "react";
import styles from "./Card.css";

/** A bordered surface around one subject. */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={clsx(styles.root, className)} {...props} />;
}

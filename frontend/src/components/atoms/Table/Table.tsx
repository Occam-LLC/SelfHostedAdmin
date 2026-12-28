import { ComponentProps } from "react";
import styles from "./Table.css";

/** A data table that scrolls sideways on narrow screens. */
export function Table(props: ComponentProps<"table">) {
  return (
    <div className={styles.scroll}>
      <table className={styles.root} {...props} />
    </div>
  );
}

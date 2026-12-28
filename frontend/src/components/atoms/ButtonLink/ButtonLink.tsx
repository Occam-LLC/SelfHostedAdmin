import { ReactNode } from "react";
import { Link } from "wouter";
import styles from "./ButtonLink.css";

/** A link to the screen where the main action of this one is done. */
export function ButtonLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={styles.root}>
      {children}
    </Link>
  );
}

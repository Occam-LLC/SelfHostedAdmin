import { ComponentProps } from "react";
import { Link } from "wouter";
import styles from "./CardLink.css";

interface CardLinkProps extends Pick<ComponentProps<"a">, "children"> {
  href: string;
}

/** Makes the card it wraps a link. */
export function CardLink({ href, children }: CardLinkProps) {
  return (
    <Link href={href} className={styles.root}>
      {children}
    </Link>
  );
}

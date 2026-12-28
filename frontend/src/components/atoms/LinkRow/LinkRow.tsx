import { ReactNode } from "react";
import { useLocation } from "wouter";
import styles from "./LinkRow.css";

interface LinkRowProps {
  /** Null for a row that leads nowhere. */
  href: string | null;
  children: ReactNode;
}

/**
 * A table row that opens `href` wherever it is clicked.
 * One of its cells must hold the same link, for the keyboard and for opening it in a new tab.
 */
export function LinkRow({ href, children }: LinkRowProps) {
  const [, navigate] = useLocation();
  if (!href) return <tr>{children}</tr>;
  return (
    <tr
      className={styles.root}
      onClick={({ target }) => {
        // links inside handle themselves, and selecting text is not a click
        if (target instanceof Element && target.closest("a")) return;
        if (window.getSelection()?.toString()) return;
        navigate(href);
      }}
    >
      {children}
    </tr>
  );
}

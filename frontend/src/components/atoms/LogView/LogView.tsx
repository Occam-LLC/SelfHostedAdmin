import { useLayoutEffect, useRef } from "react";
import styles from "./LogView.css";

interface LogViewProps {
  text: string;
}

/** Preformatted text that follows its end until the reader scrolls up. */
export function LogView({ text }: LogViewProps) {
  const element = useRef<HTMLPreElement>(null);
  const following = useRef(true);

  useLayoutEffect(() => {
    if (element.current && following.current) {
      element.current.scrollTop = element.current.scrollHeight;
    }
  }, [text]);

  return (
    <pre
      ref={element}
      className={styles.root}
      onScroll={({ currentTarget: { scrollHeight, scrollTop, clientHeight } }) => {
        following.current = scrollHeight - scrollTop - clientHeight < 40;
      }}
    >
      {text}
    </pre>
  );
}

import { globalStyle, style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({
    position: "relative",
    display: "grid",
    gridAutoFlow: "column",
    gridAutoColumns: "minmax(0, 1fr)",
    gap: theme.space.xs,
  }),
  column: style({
    display: "grid",
    gridTemplateRows: "160px auto",
    justifyItems: "center",
    padding: 0,
    border: 0,
    background: "none",
    color: "inherit",
    font: "inherit",
    cursor: "default",
  }),
  stack: style({
    display: "grid",
    alignContent: "end",
    gap: "2px",
    width: "100%",
    maxWidth: "32px",
    borderBottom: `1px solid ${theme.color.line}`,
  }),
  segment: style({ selectors: { "&:first-child": { borderRadius: "4px 4px 0 0" } } }),
  color: styleVariants(
    { ok: theme.color.ok, bad: theme.color.bad, muted: theme.color.muted },
    (background) => ({ background }),
  ),
  label: style({ fontSize: "0.6875rem", color: theme.color.muted, whiteSpace: "nowrap" }),
};

globalStyle(
  `${styles.column}:hover > ${styles.stack}, ${styles.column}:focus-visible > ${styles.stack}`,
  {
    background: theme.color.track,
  },
);

export default styles;

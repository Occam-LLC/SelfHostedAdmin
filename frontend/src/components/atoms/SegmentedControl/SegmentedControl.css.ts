import { style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const button = style({
  border: `1px solid ${theme.color.line}`,
  boxSizing: "border-box",
  height: theme.control.height,
  padding: `0 ${theme.space.md}`,
  font: "inherit",
  fontSize: theme.font.sm,
  cursor: "pointer",
  whiteSpace: "nowrap",
  // neighbours share one border
  selectors: {
    "& + &": { borderLeft: "none" },
    "&:first-child": { borderRadius: "8px 0 0 8px" },
    "&:last-child": { borderRadius: "0 8px 8px 0" },
  },
});

const styles = {
  root: style({
    display: "inline-grid",
    gridAutoFlow: "column",
    justifyContent: "start",
    maxWidth: "100%",
    overflowX: "auto",
  }),
  button: styleVariants({
    on: [button, { background: theme.color.series, color: "#ffffff" }],
    off: [button, { background: theme.color.surface, color: theme.color.muted }],
  }),
};

export default styles;

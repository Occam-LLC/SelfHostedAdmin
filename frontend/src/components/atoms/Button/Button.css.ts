import { style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const base = style({
  border: `1px solid ${theme.color.line}`,
  borderRadius: "8px",
  boxSizing: "border-box",
  minHeight: theme.control.height,
  padding: `${theme.space.xs} ${theme.space.md}`,
  background: theme.color.surface,
  color: theme.color.text,
  font: "inherit",
  fontSize: theme.font.sm,
  lineHeight: "inherit",
  whiteSpace: "nowrap",
  cursor: "pointer",
  selectors: { "&:disabled": { opacity: 0.5, cursor: "default" } },
});

const styles = {
  kind: styleVariants({
    normal: [base],
    primary: [base, { background: theme.color.series, borderColor: theme.color.series }],
    danger: [base, { color: theme.color.bad, borderColor: theme.color.bad }],
  }),
};

export default styles;

import { style, styleVariants } from "@vanilla-extract/css";
import { arrow } from "@configs/arrow";
import { theme } from "@configs/theme.css";

const option = style({
  padding: theme.space.sm,
  borderRadius: "6px",
  color: theme.color.text,
  fontSize: theme.font.md,
  cursor: "pointer",
  overflowWrap: "anywhere",
  selectors: { "&:hover": { background: theme.color.selected } },
});

const styles = {
  root: style({
    display: "flex",
    flexDirection: "column",
    gap: theme.space.xs,
    fontSize: theme.font.sm,
    color: theme.color.muted,
  }),
  field: style({ position: "relative", maxWidth: "480px" }),
  input: style({
    boxSizing: "border-box",
    width: "100%",
    background: theme.color.bg,
    color: theme.color.text,
    border: `1px solid ${theme.color.line}`,
    borderRadius: "8px",
    padding: theme.space.sm,
    font: "inherit",
    fontSize: theme.font.md,
  }),
  withArrow: style({
    paddingRight: "32px",
    backgroundImage: arrow,
    backgroundRepeat: "no-repeat",
    backgroundPosition: `right ${theme.space.sm} center`,
  }),
  list: style({
    position: "absolute",
    zIndex: 1,
    top: `calc(100% + ${theme.space.xs})`,
    left: 0,
    right: 0,
    boxSizing: "border-box",
    maxHeight: "280px",
    overflowY: "auto",
    margin: 0,
    padding: theme.space.xs,
    listStyle: "none",
    background: theme.color.surface,
    border: `1px solid ${theme.color.line}`,
    borderRadius: "8px",
    boxShadow: "0 8px 24px rgb(0 0 0 / 0.5)",
  }),
  option: styleVariants({
    on: [option, { background: theme.color.selected }],
    off: [option],
  }),
};

export default styles;

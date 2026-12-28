import { style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";
import { mediaquery } from "@configs/mediaquery";

const root = style({
  position: "sticky",
  top: 0,
  height: "100dvh",
  overflowY: "auto",
  overflowX: "hidden",
  boxSizing: "border-box",
  padding: theme.space.sm,
  background: theme.color.surface,
  borderRight: `1px solid ${theme.color.line}`,
  whiteSpace: "nowrap",
});

const item = style({
  display: "grid",
  gridAutoFlow: "column",
  gridTemplateColumns: "24px",
  justifyContent: "start",
  alignItems: "center",
  justifyItems: "center",
  gap: theme.space.sm,
  padding: theme.space.sm,
  border: "none",
  borderRadius: "8px",
  background: "transparent",
  color: theme.color.muted,
  font: "inherit",
  fontSize: theme.font.md,
  textDecoration: "none",
  cursor: "pointer",
  selectors: { "&:hover": { background: theme.color.selected, color: theme.color.text } },
});

const runner = style([
  item,
  {
    gridAutoFlow: "row",
    gridTemplateColumns: "18px minmax(0, 1fr)",
    justifyContent: "stretch",
    justifyItems: "start",
    padding: `6px ${theme.space.sm}`,
    fontSize: theme.font.sm,
  },
]);

const styles = {
  // the line runs down from the middle of the folder's icon
  contents: style({
    listStyle: "none",
    margin: `${theme.space.xs} 0 0 19px`,
    padding: `0 0 0 ${theme.space.sm}`,
    borderLeft: `1px solid ${theme.color.line}`,
  }),
  runner: styleVariants({
    on: [runner, { background: theme.color.selected, color: theme.color.series, fontWeight: 600 }],
    off: [runner],
  }),
  // cut names would hide the number at their end, the only thing that tells some runners apart
  runnerName: style({ whiteSpace: "normal", overflowWrap: "anywhere" }),
  brand: style({
    display: "grid",
    gridAutoFlow: "column",
    justifyContent: "start",
    alignItems: "center",
    gap: theme.space.sm,
    padding: `${theme.space.xs} 6px`,
    textDecoration: "none",
  }),
  name: style({
    fontFamily: "Sora, system-ui, sans-serif",
    fontWeight: 700,
    fontSize: theme.font.md,
    letterSpacing: "-0.03em",
    color: theme.color.text,
  }),
  nameAccent: style({ color: theme.color.series }),
  logo: style({
    width: "36px",
    height: "24px",
    objectFit: "contain",
    boxSizing: "border-box",
    padding: "3px",
    borderRadius: "6px",
    display: "block",
    // the navy strokes of the logo disappear on the dark surface without this
    background: "#ffffff",
  }),
  root: styleVariants({
    open: [
      root,
      {
        width: "248px",
        "@media": {
          // on narrow screens the open panel covers the page instead of squeezing it
          [mediaquery.belowMd]: { position: "fixed", zIndex: 1 },
        },
      },
    ],
    closed: [root, { width: "57px" }],
  }),
  item: styleVariants({
    on: [item, { background: theme.color.selected, color: theme.color.series, fontWeight: 600 }],
    off: [item],
  }),
};

export default styles;

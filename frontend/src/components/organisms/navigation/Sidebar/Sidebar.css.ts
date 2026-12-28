import { style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";
import { mediaquery } from "@configs/mediaquery";

const root = style({
  display: "flex",
  flexDirection: "column",
  gap: theme.space.lg,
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

const styles = {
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
  // the same shape as a section, away from them because it does not lead anywhere
  language: style([
    item,
    {
      position: "relative",
      marginTop: "auto",
      selectors: { "&:focus-within": { outline: `2px solid ${theme.color.series}` } },
    },
  ]),
  // invisible over the whole row, so that a click anywhere opens the list
  languageList: style({
    position: "absolute",
    inset: 0,
    width: "100%",
    opacity: 0,
    background: theme.color.surface,
    color: theme.color.text,
    font: "inherit",
    cursor: "pointer",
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

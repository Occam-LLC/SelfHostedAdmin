import { globalStyle, style } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const root = style({
  width: "100%",
  borderCollapse: "collapse",
  fontSize: theme.font.sm,
  fontVariantNumeric: "tabular-nums",
  whiteSpace: "nowrap",
});

globalStyle(`${root} th, ${root} td`, {
  textAlign: "left",
  padding: `${theme.space.sm} ${theme.space.sm}`,
  borderBottom: `1px solid ${theme.color.line}`,
});
globalStyle(`${root} th`, { color: theme.color.muted, fontWeight: 500 });
globalStyle(`${root} a`, { color: theme.color.series });

const styles = { root, scroll: style({ overflowX: "auto" }) };

export default styles;

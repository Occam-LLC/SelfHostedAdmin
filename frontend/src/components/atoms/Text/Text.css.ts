import { style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({ overflowWrap: "anywhere", fontVariantNumeric: "tabular-nums" }),
  size: styleVariants(theme.font, (fontSize) => ({ fontSize })),
  color: styleVariants({ text: theme.color.text, muted: theme.color.muted }, (color) => ({
    color,
  })),
};

export default styles;

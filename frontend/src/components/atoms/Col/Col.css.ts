import { style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({ display: "flex", flexDirection: "column" }),
  gap: styleVariants(theme.space, (gap) => ({ gap })),
};

export default styles;

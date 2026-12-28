import { style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({ display: "inline-block", width: "8px", height: "8px", borderRadius: "50%" }),
  color: styleVariants(
    { ok: theme.color.ok, active: theme.color.active, muted: theme.color.muted },
    (background) => ({ background }),
  ),
};

export default styles;

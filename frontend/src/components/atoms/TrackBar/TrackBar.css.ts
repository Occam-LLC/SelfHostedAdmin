import { style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({ position: "relative" }),
  track: style({
    position: "relative",
    height: "20px",
    borderRadius: "4px",
    background: theme.color.track,
    overflow: "hidden",
  }),
  span: style({ position: "absolute", top: 0, bottom: 0, minWidth: "2px" }),
  color: styleVariants(
    {
      ok: theme.color.ok,
      bad: theme.color.bad,
      active: theme.color.active,
      muted: theme.color.muted,
    },
    (background) => ({ background }),
  ),
};

export default styles;

const SHOWN = 2;

/**
 * Names the labels that tell runners apart, on one short line.
 * A runner without custom ones only takes jobs for the labels that every runner has.
 */
export function shortenLabels(customLabels: string[]) {
  if (customLabels.length === 0) return "self-hosted";
  const rest = customLabels.length - SHOWN;
  return customLabels.slice(0, SHOWN).join(", ") + (rest > 0 ? ` +${rest}` : "");
}

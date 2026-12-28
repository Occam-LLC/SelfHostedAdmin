const MAX_LINES = 5000;
const colorCodes = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

/** Appends runner log text, dropping color codes and all but the newest lines. */
export function appendLog(log: string, text: string) {
  const clean = (log + text).replace(colorCodes, "").replaceAll("\uFEFF", "");
  const lines = clean.split("\n");
  return lines.length > MAX_LINES ? lines.slice(-MAX_LINES).join("\n") : clean;
}

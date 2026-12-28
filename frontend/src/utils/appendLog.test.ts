import { expect, test } from "bun:test";
import { appendLog } from "./appendLog";

const escape = String.fromCharCode(27);

test("removes color codes, including one split between two chunks", () => {
  const log = appendLog("", `\uFEFF${escape}[36;1mecho${escape}[0m\n${escape}[3`);

  expect(appendLog(log, "1mred\n")).toBe("echo\nred\n");
});

test("keeps only the newest lines", () => {
  const lines = appendLog("", `${"x\n".repeat(6000)}last`).split("\n");

  expect(lines.length).toBe(5000);
  expect(lines.at(-1)).toBe("last");
});

import { expect, test } from "bun:test";
import { formatElapsed } from "./formatElapsed";

test.each([
  ["under a minute", 5_900, "0:05"],
  ["minutes", 65_000, "1:05"],
  ["from one hour", 3_661_000, "1:01:01"],
  ["a start slightly ahead of this clock", -2_000, "0:00"],
])("shows %s", (_, elapsed, expected) => {
  expect(formatElapsed(0, elapsed)).toBe(expected);
});

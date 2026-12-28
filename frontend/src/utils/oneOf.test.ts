import { expect, test } from "bun:test";
import { oneOf } from "./oneOf";

const options = ["DAY", "WEEK"] as const;

test("keeps a known value", () => {
  expect(oneOf(options, "DAY", "WEEK")).toBe("DAY");
});

test("falls back when the value is missing or unknown", () => {
  expect(oneOf(options, null, "WEEK")).toBe("WEEK");
  expect(oneOf(options, "YEAR", "WEEK")).toBe("WEEK");
});

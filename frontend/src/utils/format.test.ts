import { expect, test } from "bun:test";
import { locales } from "../i18n/locale";
import { formatDuration } from "./format";

test.each([
  [null, "—"],
  [45_000, "45s"],
  [192_000, "3m 12s"],
  [7_500_000, "2h 5m"],
])("formats %p as %s", (ms, expected) => {
  expect(formatDuration(ms, locales.en.dictionary.duration)).toBe(expected);
});

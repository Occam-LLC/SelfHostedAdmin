import { expect, test } from "bun:test";
import { locales } from "../i18n/locale";
import { formatBytes, formatDuration } from "./format";

test.each([
  [null, "—"],
  [45_000, "45s"],
  [192_000, "3m 12s"],
  [7_500_000, "2h 5m"],
])("formats %p as %s", (ms, expected) => {
  expect(formatDuration(ms, locales.en.dictionary.duration)).toBe(expected);
});

test.each([
  [0, "0 MB"],
  [300 * 1024 ** 2, "300 MB"],
  [2.5 * 1024 ** 3, "2.5 GB"],
])("formats %p bytes as %s", (bytes, expected) => {
  expect(formatBytes(bytes)).toBe(expected);
});

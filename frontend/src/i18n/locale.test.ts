import { expect, test } from "bun:test";
import { locales, toLocale } from "./locale";

test.each([
  ["ja", "ja"],
  ["zh-CN", "zh-CN"],
  ["fr", "en"],
  [null, "en"],
] as const)("reads the stored locale %p as %s", (stored, expected) => {
  expect(toLocale(stored)).toBe(expected);
});

test("gives every locale every message", () => {
  const paths = (value: object, prefix = ""): string[] =>
    Object.entries(value).flatMap(([key, child]) =>
      typeof child === "object" ? paths(child, `${prefix}${key}.`) : [`${prefix}${key}`],
    );
  const expected = paths(locales.en.dictionary);

  for (const { dictionary } of Object.values(locales)) {
    expect(paths(dictionary)).toEqual(expected);
  }
});

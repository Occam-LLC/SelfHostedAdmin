import { expect, test } from "bun:test";
import { shortenLabels } from "./shortenLabels";

test("names up to two custom labels and counts the rest", () => {
  expect(shortenLabels(["ios"])).toBe("ios");
  expect(shortenLabels(["ios", "fast"])).toBe("ios, fast");
  expect(shortenLabels(["ios", "fast", "xcode", "m4"])).toBe("ios, fast +2");
});

test("names the common label of a runner without custom ones", () => {
  expect(shortenLabels([])).toBe("self-hosted");
});

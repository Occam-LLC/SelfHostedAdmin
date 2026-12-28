import { expect, test } from "bun:test";
import { Runner } from "@generated/api";
import { sortRunners } from "./sortRunners";

test("keeps the runners of one target together, in the order of their numbers", () => {
  const runner = (target: string, name: string) =>
    ({ gitHubUrl: `https://github.com/${target}`, name }) as Runner;
  const sorted = sortRunners([
    runner("o/web", "mac-10"),
    runner("o/web", "mac-9"),
    runner("o/api", "zeta"),
  ]);

  expect(sorted.map(({ name }) => name)).toEqual(["zeta", "mac-9", "mac-10"]);
});

import { describe, expect, it } from "vitest";
import { parseCacheLookups } from "../../../src/services/caches/parseCacheLookups";

const log = (...lines: string[]) =>
  lines.map((line, index) => `2026-01-02T03:04:0${index}.0000000Z ${line}`).join("\n");

describe("parseCacheLookups", () => {
  it.each([
    [
      "a hit once, although two lines report it",
      ["Cache hit for: npm-1", "Cache restored from key: npm-1"],
      [{ key: "npm-1", outcome: "HIT" }],
    ],
    [
      "a restore key as a partial hit",
      ["Cache hit for restore-key: npm-0", "Cache restored from key: npm-0"],
      [{ key: "npm-0", outcome: "PARTIAL" }],
    ],
    [
      "a hit from actions that log only one line",
      ["Cache restored from key: go-1"],
      [{ key: "go-1", outcome: "HIT" }],
    ],
    [
      "the primary key of a miss",
      ["Cache not found for input keys: npm-1, npm-, n"],
      [{ key: "npm-1", outcome: "MISS" }],
    ],
    [
      "a miss without a key",
      ["npm cache is not found", "Cache is not found"],
      [
        { key: null, outcome: "MISS" },
        { key: null, outcome: "MISS" },
      ],
    ],
    [
      "nothing for saving, or for text that only mentions a cache",
      [
        "Cache hit occurred on the primary key npm-1, not saving cache.",
        "Cache saved with key: npm-1",
        'echo "Cache hit for: x"',
      ],
      [],
    ],
  ])("reports %s", (_, lines, expected) => {
    expect(parseCacheLookups(log(...lines)).lookups).toEqual(expected);
  });

  it("skips the lines it has handled before", () => {
    const text = log("Cache hit for: a", "Cache hit for: b");

    expect(parseCacheLookups(text, "2026-01-02T03:04:00.0000000Z")).toEqual({
      lookups: [{ key: "b", outcome: "HIT" }],
      seenUntil: "2026-01-02T03:04:01.0000000Z",
    });
  });
});

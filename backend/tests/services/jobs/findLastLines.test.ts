import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { findLastLines } from "../../../src/services/jobs/findLastLines";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "lines-"));
});
afterEach(() => rm(root, { recursive: true }));

async function lastLines(texts: string[], count: number) {
  const pages = texts.map((_, index) => join(root, `${index}.log`));
  await Promise.all(pages.map((page, index) => writeFile(page, texts[index]!)));
  const positions = await findLastLines(pages, count);
  const parts = await Promise.all(
    pages.map(async (page) => (await readFile(page)).subarray(positions.get(page)).toString()),
  );
  return parts.join("");
}

it.each([
  ["part of a page", ["a\nb\nc\n"], 2, "b\nc\n"],
  ["lines across pages", ["a\nb\n", "c\n"], 2, "b\nc\n"],
  ["everything when it is short", ["a\n", "b\n"], 5, "a\nb\n"],
  ["nothing of an empty log", [""], 5, ""],
])("finds %s", async (_, texts, count, expected) => {
  expect(await lastLines(texts, count)).toBe(expected);
});

it("finds lines longer than what it reads at once", async () => {
  const long = `${"x".repeat(600_000)}\n`;

  expect(await lastLines([`first\n${long}last\n`], 2)).toBe(`${long}last\n`);
});

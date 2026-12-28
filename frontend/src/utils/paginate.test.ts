import { expect, test } from "bun:test";
import { paginate } from "./paginate";

const items = Array.from({ length: 60 }, (_, index) => index);

test.each([
  [1, { page: 1, from: 1, to: 25 }],
  [3, { page: 3, from: 51, to: 60 }],
  [99, { page: 3, from: 51, to: 60 }],
  [-1, { page: 1, from: 1, to: 25 }],
  [Number.NaN, { page: 1, from: 1, to: 25 }],
])("page %p", (wanted, expected) => {
  expect(paginate(items, wanted)).toMatchObject({ pages: 3, ...expected });
});

test("has one empty page without items", () => {
  expect(paginate([], 2)).toEqual({ page: 1, pages: 1, items: [], from: 0, to: 0 });
});

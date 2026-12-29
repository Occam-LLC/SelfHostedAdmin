import { expect, test } from "bun:test";
import { findRunner } from "./findRunner";

const web = { id: "ios@web", otherIds: ["ios", "ios@web"] };
const api = { id: "ios@api", otherIds: ["ios", "ios@api"] };

test("opens a runner by an id it had before, unless that means several", () => {
  expect(findRunner([web], "ios")).toBe(web);
  expect(findRunner([{ ...web, id: "ios" }], "ios@web")).toMatchObject({ id: "ios" });
  expect(findRunner([web, { ...api, id: "ios" }], "ios")).toMatchObject({ otherIds: api.otherIds });
  expect(findRunner([web, api], "ios")).toBeUndefined();
  expect(findRunner([web], "ios@api")).toBeUndefined();
});

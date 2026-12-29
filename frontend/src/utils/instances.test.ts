import { expect, test } from "bun:test";
import { instanceLabel } from "./instances";

test("shows the number, or the whole name when there is none to tell it apart", () => {
  expect(instanceLabel({ name: "mini-etax-agent-3", number: 3 })).toBe("#3");
  expect(instanceLabel({ name: "actions-runner-agenthub", number: null })).toBe(
    "actions-runner-agenthub",
  );
});

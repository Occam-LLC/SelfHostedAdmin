import { expect, it } from "vitest";
import { groupInstances, Instance } from "../../../src/services/runners/groupInstances";

const instance = (
  path: string,
  name: string,
  customLabels: string[] | null,
  changes: Partial<Instance> = {},
): Instance => ({
  directory: `/runners/${name}`,
  name,
  gitHubUrl: `https://github.com/${path}`,
  customLabels,
  runnerGroupId: null,
  isRemoved: false,
  ...changes,
});
const idsOf = (instances: Instance[]) => groupInstances(instances).map(({ id }) => id);

it("makes one runner of all that take the same jobs", () => {
  const names = ["mini-etax-agent-1", "mini-etax-agent-2", "mini-etax-agent-10"];
  const [runner, ...others] = groupInstances([
    ...names.map((name) => instance("o/etax-agent", name, ["Etax", "agent"])),
    instance("O/etax-agent", "mini-etax-agent-3", ["agent", "etax"]),
  ]);
  expect(others).toEqual([]);
  expect(runner).toMatchObject({ id: "agent,etax", name: "agent, Etax" });
  expect(runner!.instances.map(({ number }) => number)).toEqual([1, 2, 3, 10]);
});

it("keeps runners of different addresses, labels and groups apart", () => {
  expect(
    idsOf([
      instance("o/web", "a-1", []),
      instance("o/api", "a-2", []),
      instance("o/web", "a-3", ["ios"]),
      instance("o/web", "a-4", ["ios", "fast"]),
    ]).sort(),
  ).toEqual(["fast,ios", "ios", "self-hosted@api", "self-hosted@web"]);
  expect(idsOf([instance("a/web", "a-1", []), instance("b/web", "a-2", [])])).toEqual([
    "self-hosted@a.web",
    "self-hosted@b.web",
  ]);
  const grouped = instance("acme", "a-2", [], { runnerGroupId: 5 });
  expect(idsOf([instance("acme", "a-1", []), grouped])).toEqual([
    "self-hosted@acme.group-5",
    "self-hosted@acme.group-default",
  ]);
});

it("does not take unknown labels for none", () => {
  const runners = groupInstances([
    instance("o/web", "a-1", []),
    instance("o/web", "a-2", null),
    instance("o/web", "a-3", null),
  ]);
  expect(runners.map(({ id, name }) => [id, name])).toEqual([
    ["unknown@web", "o/web"],
    ["self-hosted", "self-hosted"],
  ]);
  expect(runners[0]!.instances).toHaveLength(2);
});

it("gives every runner an address of its own that a browser keeps", () => {
  expect(idsOf([instance("o/web", "a-1", ["new"])])).toEqual(["new@web"]);
  expect(idsOf([instance("o/web", "a-1", [".."])])).toEqual(["..@web"]);
  const ids = idsOf([instance("o/web", "a-1", ["a/b"]), instance("o/web", "a-2", ["a b"])]);
  expect(new Set(ids).size).toBe(2);
  expect(ids.join()).not.toMatch(/[/\s]/);
});

it("shows a number only while it can mean one instance, removed ones included", () => {
  const [runner] = groupInstances([
    instance("o/web", "actions-runner-web", ["web"]),
    instance("o/web", "mini-web-3", ["web"]),
    instance("o/web", "other-3", ["web"], { isRemoved: true }),
    instance("o/web", "mini-web-4", ["web"], { isRemoved: true }),
  ]);
  const numbers = (items: { name: string; number: number | null }[]) =>
    Object.fromEntries(items.map(({ name, number }) => [name, number]));
  expect(numbers(runner!.instances)).toEqual({ "actions-runner-web": null, "mini-web-3": null });
  expect(numbers(runner!.removedInstances)).toEqual({ "other-3": null, "mini-web-4": 4 });
});

it("does not let a removed runner take the address of one that is there", () => {
  const removed = instance("o/web", "a-1", ["ios"], { isRemoved: true });
  const runners = groupInstances([removed, instance("o/api", "a-2", ["ios"])]);
  expect(runners.map(({ id, instances }) => [id, instances.length])).toEqual([
    ["ios", 1],
    ["ios@web", 0],
  ]);
});

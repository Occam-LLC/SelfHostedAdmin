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
  expect(runner).toMatchObject({ id: "etax-agent", name: "etax-agent" });
  expect(runner!.instances.map(({ number }) => number)).toEqual([1, 2, 3, 10]);
});

it("names a runner after its repository, and adds only what tells it from the others", () => {
  const namesOf = (instances: Instance[]) =>
    groupInstances(instances).map(({ id, name }) => [id, name]);
  // a label that all have tells nothing
  expect(
    namesOf([
      instance("o/Web", "a-1", ["mini3"]),
      instance("o/api", "a-2", ["mini3", "ios"]),
      instance("o/api", "a-3", ["mini3", "Fast", "docker"]),
      instance("o/api", "a-4", ["mini3"]),
      instance("acme", "a-5", []),
    ]),
  ).toEqual([
    ["acme", "acme"],
    ["api@docker,fast", "api (docker, Fast)"],
    ["api@ios", "api (ios)"],
    ["api@mini3", "api (mini3)"],
    ["web", "Web"],
  ]);
  expect(
    namesOf([
      instance("o/web", "a-1", []),
      instance("o/web", "a-2", ["ios"]),
      instance("p/web", "a-3", []),
    ]),
  ).toEqual([
    ["o.web@ios", "o/web (ios)"],
    ["o.web@self-hosted", "o/web (self-hosted)"],
    ["p.web", "p/web"],
  ]);
  const grouped = instance("acme", "a-2", [], { runnerGroupId: 5 });
  expect(namesOf([instance("acme", "a-1", []), grouped])).toEqual([
    ["acme@self-hosted.group-5", "acme (self-hosted, group 5)"],
    ["acme@self-hosted.group-default", "acme (self-hosted, group default)"],
  ]);
});

it("does not take unknown labels for none", () => {
  const runners = groupInstances([
    instance("o/web", "a-1", []),
    instance("o/web", "a-2", null),
    instance("o/web", "a-3", null),
  ]);
  expect(runners.map(({ name, instances }) => [name, instances.length])).toEqual([
    ["web (?)", 2],
    ["web (self-hosted)", 1],
  ]);
});

it("gives every runner an address of its own that a browser keeps", () => {
  expect(idsOf([instance("o/new", "a-1", [])])).toEqual(["new~2"]);
  const ids = idsOf([
    instance("o/web", "a-1", ["a/b"]),
    instance("o/web", "a-2", ["a b"]),
    instance("o/web", "a-3", null),
  ]);
  expect(new Set(ids).size).toBe(3);
  expect(ids.join()).not.toMatch(/[/\s?]/);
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

it("does not let a removed runner change the name of one that is there", () => {
  const removed = instance("o/web", "a-1", ["ios"], { isRemoved: true });
  const runners = groupInstances([removed, instance("o/web", "a-2", ["mini3"])]);
  expect(runners.map(({ id, instances }) => [id, instances.length])).toEqual([
    ["web", 1],
    ["web@ios", 0],
  ]);
});

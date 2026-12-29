/** What decides which jobs a registered runner takes. */
export interface Traits {
  gitHubUrl: string;
  /** Without the labels every runner gets. Null while GitHub has not told them. */
  customLabels: string[] | null;
  /** Null for the default group of an organization, and for repositories. */
  runnerGroupId: number | null;
}

/** One registered runner on this machine, or the records of a removed one. */
export interface Instance extends Traits {
  directory: string;
  /** The name GitHub has for it. */
  name: string;
  isRemoved: boolean;
}

export interface NumberedInstance extends Instance {
  /** Null when the name ends in none, or in the same one as another of the runner. */
  number: number | null;
}

/** What the screens call a runner: the instances that take the same jobs, however many. */
export interface RunnerGroup extends Traits {
  /** Names the runner in addresses. */
  id: string;
  /** The addresses it has while other runners have the same labels, or have not. */
  otherIds: string[];
  name: string;
  /** The ones registered now. */
  instances: NumberedInstance[];
  removedInstances: NumberedInstance[];
}

const sortLabels = (labels: string[]) =>
  [...labels].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase(), "en"));

/** Instances with the same key take the same jobs. Unknown labels are never taken for none. */
export const toKey = ({ gitHubUrl, customLabels, runnerGroupId }: Traits) =>
  JSON.stringify([
    gitHubUrl.toLowerCase(),
    customLabels && sortLabels(customLabels).map((label) => label.toLowerCase()),
    customLabels && runnerGroupId,
  ]);

const pathOf = (gitHubUrl: string) => new URL(gitHubUrl).pathname.slice(1).replace(/\/$/, "");

/** Names a runner after its labels, or after its address while they are unknown. */
export const nameOf = ({ gitHubUrl, customLabels }: Traits) =>
  customLabels ? sortLabels(customLabels).join(", ") || "self-hosted" : pathOf(gitHubUrl);

/** The number at the end of a runner's name. */
export function findNumber(name: string) {
  const digits = /-(\d{1,9})$/.exec(name)?.[1];
  return digits ? Number(digits) : null;
}

// addresses of other screens, or no names of a path segment
const RESERVED = new Set(["new", ".", ".."]);

/** The addresses and names a runner can have, from the shortest to the most exact one. */
function listNames(traits: Traits) {
  const { customLabels, runnerGroupId } = traits;
  const path = pathOf(traits.gitHubUrl);
  const target = path.toLowerCase().split("/").at(-1) ?? "";
  const base = customLabels
    ? (sortLabels(customLabels).join(",") || "self-hosted")
        .toLowerCase()
        .replace(/[\s/\\?#%]+/g, "-")
    : "unknown";
  const name = nameOf(traits);
  const full = `${base}@${path.toLowerCase().replace("/", ".")}`;
  const exact = {
    id: `${full}.group-${runnerGroupId ?? "default"}`,
    name: `${name} (${path}, group ${runnerGroupId ?? "default"})`,
  };
  if (!customLabels) return [{ id: `${base}@${target}`, name }, { id: full, name }, exact];
  return [
    { id: base, name },
    { id: `${base}@${target}`, name: `${name} (${path.split("/").at(-1)})` },
    { id: full, name: `${name} (${path})` },
    exact,
  ];
}

/** Gives each runner the shortest address no other one has. All that share one get a longer one. */
function assignNames(groups: Traits[], taken: Set<string>) {
  const options = groups.map(listNames);
  const levels = groups.map(() => 0);
  const current = () => options.map((list, index) => list[levels[index]!]!);
  for (;;) {
    const names = current();
    const clashing = names.flatMap(({ id }, index) =>
      (RESERVED.has(id) || taken.has(id) || names.filter((other) => other.id === id).length > 1) &&
      levels[index]! < options[index]!.length - 1
        ? [index]
        : [],
    );
    if (clashing.length === 0) break;
    for (const index of clashing) levels[index]!++;
  }
  // labels that differ only in characters an address cannot have
  const seen = new Set(taken);
  return current().map(({ id, name }, index) => {
    let unique = id;
    for (let count = 2; seen.has(unique); count++) unique = `${id}~${count}`;
    seen.add(unique);
    return { id: unique, name, otherIds: options[index]!.map((option) => option.id) };
  });
}

/** Puts the instances that take the same jobs together, sorted by name. */
export function groupInstances(instances: Instance[]): RunnerGroup[] {
  const groups = new Map<string, Instance[]>();
  for (const instance of instances) {
    const key = toKey(instance);
    groups.set(key, [...(groups.get(key) ?? []), instance]);
  }
  const members = [...groups.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, items]) => [...items].sort((a, b) => a.directory.localeCompare(b.directory, "en")));
  // a removed runner must not take an address from one that is there
  const isLive = (items: Instance[]) => items.some((item) => !item.isRemoved);
  members.sort((a, b) => Number(isLive(b)) - Number(isLive(a)));
  const live = members.filter(isLive).map((items) => items[0]!);
  const gone = members.filter((items) => !isLive(items)).map((items) => items[0]!);
  const liveNames = assignNames(live, new Set());
  const names = [...liveNames, ...assignNames(gone, new Set(liveNames.map(({ id }) => id)))];
  return members
    .map((items, index) => {
      // the removed ones count too, or a past job would point to another runner
      const numbers = items.map((item) => findNumber(item.name));
      const numbered = items
        .map((item, position) => {
          const number = numbers[position]!;
          const isShared = numbers.filter((other) => other === number).length > 1;
          return { ...item, number: isShared ? null : number };
        })
        .sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity));
      const { gitHubUrl, customLabels, runnerGroupId } = items[0]!;
      return {
        ...names[index]!,
        gitHubUrl,
        customLabels: customLabels && sortLabels(customLabels),
        runnerGroupId: customLabels && runnerGroupId,
        instances: numbered.filter((item) => !item.isRemoved),
        removedInstances: numbered.filter((item) => item.isRemoved),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}

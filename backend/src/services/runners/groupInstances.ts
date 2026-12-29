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
  /** Addresses it has while there are other runners it could be taken for, or are not. */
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

const targetOf = (gitHubUrl: string) => pathOf(gitHubUrl).split("/").at(-1) ?? "";

const isSameAddress = (a: Traits, b: Traits) =>
  a.gitHubUrl.toLowerCase() === b.gitHubUrl.toLowerCase();

const UNKNOWN = ["?"];

/** Names a runner that is being added, so that it reads apart from those of its address. */
export function nameNew(traits: Traits, runners: RunnerGroup[]) {
  const target = targetOf(traits.gitHubUrl);
  const isAlone = !runners.some(
    (runner) => runner.instances.length > 0 && isSameAddress(runner, traits),
  );
  if (isAlone) return target;
  const labels = sortLabels(traits.customLabels ?? UNKNOWN).join(", ");
  return `${target} (${labels || "self-hosted"})`;
}

/** The number at the end of a runner's name. */
export function findNumber(name: string) {
  const digits = /-(\d{1,9})$/.exec(name)?.[1];
  return digits ? Number(digits) : null;
}

// addresses of other screens
const RESERVED = ["new"];

const toSegment = (text: string) => text.toLowerCase().replace(/[\s/\\?#%]+/g, "-");

/** The labels that tell a runner from the others of its address, or all when none does. */
function findOwnLabels({ customLabels }: Traits, siblings: Traits[]) {
  if (!customLabels) return UNKNOWN;
  const known = siblings.flatMap((item) => (item.customLabels ? [item.customLabels] : []));
  const isShared = (label: string) =>
    known.every((labels) => labels.some((item) => item.toLowerCase() === label.toLowerCase()));
  const own = known.length > 0 ? customLabels.filter((label) => !isShared(label)) : [];
  const labels = sortLabels(own.length > 0 ? own : customLabels);
  return labels.length > 0 ? labels : ["self-hosted"];
}

/**
 * Names a runner after its repository or organization. The owner is added while another repository
 * has the same name, and labels while the address has other runners in `rivals`.
 */
function nameRunner(traits: Traits, rivals: Traits[], all: Traits[]) {
  const { gitHubUrl, runnerGroupId } = traits;
  const target = targetOf(gitHubUrl);
  const isTargetShared = rivals.some(
    (item) =>
      !isSameAddress(item, traits) &&
      targetOf(item.gitHubUrl).toLowerCase() === target.toLowerCase(),
  );
  const path = isTargetShared ? pathOf(gitHubUrl) : target;
  const address = toSegment(path.replace("/", "."));
  const siblings = rivals.filter((item) => isSameAddress(item, traits));
  if (siblings.length === 1) return { id: address, name: path };

  const labels = findOwnLabels(
    traits,
    all.filter((item) => isSameAddress(item, traits)),
  );
  const hasSameLabels = (item: Traits) =>
    toKey({ ...item, runnerGroupId: null }) === toKey({ ...traits, runnerGroupId: null });
  const differsByGroup = siblings.filter(hasSameLabels).length > 1;
  const group = runnerGroupId ?? "default";
  return {
    id: `${address}@${toSegment(labels.join(","))}${differsByGroup ? `.group-${group}` : ""}`,
    name: `${path} (${labels.join(", ")}${differsByGroup ? `, group ${group}` : ""})`,
  };
}

/** Names the runners. Removed ones must not change the name of one that is there. */
function assignNames(live: Traits[], gone: Traits[]) {
  const all = [...live, ...gone];
  const seen = new Set(RESERVED);
  return all.map((traits, index) => {
    const { id, name } = nameRunner(traits, index < live.length ? live : all, all);
    // labels that differ only in characters an address cannot have
    let unique = id;
    for (let count = 2; seen.has(unique); count++) unique = `${id}~${count}`;
    seen.add(unique);
    const path = pathOf(traits.gitHubUrl);
    const addresses = [targetOf(traits.gitHubUrl), path.replace("/", ".")].map(toSegment);
    // removed ones count, so that a link stays valid when the others of an address are deleted
    const siblings = all.filter((item) => isSameAddress(item, traits));
    const labels = [siblings, []].map((items) => toSegment(findOwnLabels(traits, items).join(",")));
    const otherIds = addresses.flatMap((address) => [
      address,
      ...labels.map((item) => `${address}@${item}`),
    ]);
    return { id: unique, name, otherIds };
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
  const names = assignNames(live, gone);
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

import { RemovedRunner, Runner } from "@generated/api";

/**
 * Finds the runner an address names. Its id gets longer or shorter when runners with the same
 * labels come and go, and a link from before still opens it, unless it could mean several.
 */
export function findRunner<T extends Pick<Runner | RemovedRunner, "id" | "otherIds">>(
  runners: T[],
  id: string,
) {
  const exact = runners.find((runner) => runner.id === id);
  if (exact) return exact;
  const others = runners.filter(({ otherIds }) => otherIds.includes(id));
  return others.length === 1 ? others[0] : undefined;
}

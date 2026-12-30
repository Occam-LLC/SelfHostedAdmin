import { Runner } from "@generated/api";

/** Runners of the same repository or organization together, and by name with 10 after 9. */
export const sortRunners = <T extends Pick<Runner, "gitHubUrl" | "name">>(runners: T[]) =>
  runners.toSorted(
    (a, b) =>
      a.gitHubUrl.localeCompare(b.gitHubUrl) ||
      a.name.localeCompare(b.name, undefined, { numeric: true }),
  );

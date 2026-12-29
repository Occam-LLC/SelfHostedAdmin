import { InstanceName, Runner, RunnerStatus } from "@generated/api";

/** What the screens call one of the registered runners that make up a runner. */
export const instanceLabel = ({ name, number }: InstanceName) =>
  number === null ? name : `#${number}`;

export const STATUS_ORDER = [RunnerStatus.BUSY, RunnerStatus.IDLE, RunnerStatus.STOPPED];

export const countInstances = ({ instances }: Pick<Runner, "instances">, status: RunnerStatus) =>
  instances.filter((instance) => instance.status === status).length;

import { useGetStorage } from "@generated/api";

const REFETCH_MS = 10 * 60 * 1000;

/** The disk space each runner takes. Every screen shows this same measurement. */
export function useStorage() {
  const { data, error } = useGetStorage({
    query: { refetchInterval: REFETCH_MS, staleTime: REFETCH_MS },
  });
  const items = data?.data.items;
  return {
    items,
    measuredAt: data?.data.measuredAt,
    failed: !items && !!error,
    /** Null until the runner has been measured. */
    totalOf: (runnerId: string) =>
      data?.data.runnerIds.includes(runnerId)
        ? data.data.items
            .filter((item) => item.runnerId === runnerId)
            .reduce((sum, item) => sum + item.sizeBytes, 0)
        : null,
  };
}

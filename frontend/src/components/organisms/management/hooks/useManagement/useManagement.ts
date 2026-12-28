import { useQueryClient } from "@tanstack/react-query";
import {
  getGetRunnerManagementQueryKey,
  getListRunnersQueryKey,
  useCancelOperation,
  useChangeRunner,
  useGetRunnerManagement,
  useImportRunners,
  useRetryOperation,
  useScaleRunners,
} from "@generated/api";

/** The runner groups, the changes going on, and what can be done about them. */
export function useManagement() {
  const client = useQueryClient();
  const { data, error } = useGetRunnerManagement({ query: { refetchInterval: 3000 } });
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: getGetRunnerManagementQueryKey() }),
      client.invalidateQueries({ queryKey: getListRunnersQueryKey() }),
    ]);
  const mutation = { mutation: { onSettled: refresh } };
  return {
    management: data?.data,
    failed: Boolean(error),
    scale: useScaleRunners(mutation),
    change: useChangeRunner(mutation),
    takeOver: useImportRunners(mutation),
    retry: useRetryOperation(mutation),
    cancel: useCancelOperation(mutation),
  };
}

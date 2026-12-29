import { useQueryClient } from "@tanstack/react-query";
import {
  useAddRunners,
  useAddToRunnerGroup,
  getGetRunnerManagementQueryKey,
  getListRunnersQueryKey,
  useCancelOperation,
  useChangeRunner,
  useGetRunnerManagement,
  useImportRunners,
  useRetryOperation,
} from "@generated/api";

/** The changes going on and what can be changed. */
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
    add: useAddRunners(mutation),
    addSame: useAddToRunnerGroup(mutation),
    change: useChangeRunner(mutation),
    takeOver: useImportRunners(mutation),
    retry: useRetryOperation(mutation),
    cancel: useCancelOperation(mutation),
  };
}

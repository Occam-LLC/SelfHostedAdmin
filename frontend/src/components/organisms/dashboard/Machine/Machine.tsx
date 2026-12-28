import { MachineStatus, StorageTotals } from "@components/organisms/machine";
import { DataGate } from "../DataGate";

/** The load of the machine and how much of its disk the runners take. */
export function Machine() {
  return (
    <DataGate>
      {({ runners }) => (
        <>
          <MachineStatus />
          <StorageTotals runners={runners} />
        </>
      )}
    </DataGate>
  );
}

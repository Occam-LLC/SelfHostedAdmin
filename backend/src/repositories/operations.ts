import { join } from "node:path";
import { z } from "zod";
import { env } from "../lib/env";
import { readJson, writeJson } from "../lib/jsonFile";
import { Operation, StoredOperationSchema } from "../schemas/operation";

const file = () => join(env.DATA_DIR, "operations.json");
let saving = Promise.resolve();

/** Returns the saved operations, without the ones that cannot be read. */
export async function loadOperations() {
  const saved = (await readJson(file(), z.array(z.unknown()))) ?? [];
  return saved.flatMap((item) => {
    const { data, error } = StoredOperationSchema.safeParse(item);
    if (error) console.error("skipping an operation that cannot be read:", error);
    return data ?? [];
  });
}

/** Stores the operations that have not finished, one write at a time. */
export function saveOperations(operations: Operation[]) {
  const copy = structuredClone(operations);
  saving = saving
    .then(() => writeJson(file(), copy))
    .catch((error: unknown) => console.error("could not save the operations:", error));
  return saving;
}

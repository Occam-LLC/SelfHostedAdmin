import { join } from "node:path";
import { z } from "zod";
import { env } from "../lib/env";
import { readJson, writeJson } from "../lib/jsonFile";
import { Operation, OperationSchema } from "../schemas/operation";

const file = () => join(env.DATA_DIR, "operations.json");
let saving = Promise.resolve();

export async function loadOperations() {
  return (await readJson(file(), z.array(OperationSchema))) ?? [];
}

/** Stores the operations that have not finished, one write at a time. */
export function saveOperations(operations: Operation[]) {
  const copy = structuredClone(operations);
  saving = saving
    .then(() => writeJson(file(), copy))
    .catch((error: unknown) => console.error("could not save the operations:", error));
  return saving;
}

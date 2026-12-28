import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { api, openApiInfo } from "../src/routes";

const document = api.getOpenAPI31Document(openApiInfo);
await writeFile(join(import.meta.dir, "../openapi.json"), `${JSON.stringify(document, null, 2)}\n`);

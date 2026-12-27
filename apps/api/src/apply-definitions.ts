import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import { definitionVersionSchema } from "@knit-arcade/contracts";
import { createDatabase } from "@knit-arcade/database";
import { z } from "zod";

import { readDefinitionsConfig } from "./config.ts";
import { createDefinitionModules } from "./definition-modules.ts";
import { createLogger } from "./logger.ts";
import { publishDefinition } from "./modules/administration/index.ts";

// Publishes the definitions of a file as the CMS would, for development and tests. The image of the API does not contain it.
const fileSchema = z.array(
  z.strictObject({
    kind: z.string(),
    id: z.uuid(),
    version: definitionVersionSchema,
    document: z.json(),
  }),
);

const { positionals } = parseArgs({ allowPositionals: true });
const [file] = positionals;
if (file === undefined) throw new Error("Name the file with the definitions");
const definitions = fileSchema.parse(JSON.parse(await readFile(file, "utf8")));

const { databaseUrl, ...config } = readDefinitionsConfig(process.env);
const logger = createLogger("warn");
const database = createDatabase({
  url: databaseUrl,
  onError: (error) => logger.warn({ err: error }, "database connection lost"),
});
const clock = () => new Date();
const { kinds } = createDefinitionModules({ database, logger, clock, config });

try {
  for (const { kind: name, id, version, document } of definitions) {
    const kind = kinds.find((candidate) => candidate.kind === name);
    if (kind === undefined) throw new Error(`The kind ${name} does not exist`);
    // One after the other, because a later one may refer to an earlier one.
    // oxlint-disable-next-line no-await-in-loop
    const result = await publishDefinition(
      { database, clock },
      { kind, id, version, document, actor: null },
    );
    console.log(`${name} ${id} ${version}: ${result.status}`);
    if (result.status === "accepted") continue;
    process.exitCode = 1;
    if (result.status === "refused") console.error(result.reasons);
    else console.error(`Version ${result.currentVersion} is in force`);
  }
} finally {
  await database.destroy();
}

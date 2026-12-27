import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import { createDatabase } from "@knit-arcade/database";
import { z } from "zod";

import { readMigrationConfig } from "./config.ts";
import { createLogger } from "./logger.ts";
import { importGame } from "./modules/game-catalog/index.ts";

// Takes the named games of a file with manifests into the catalog: `<file> <game>...`. It can run beside the API.
const { positionals } = parseArgs({ allowPositionals: true });
const [file, ...gameIds] = positionals;
if (file === undefined || gameIds.length === 0) {
  throw new Error("Name the file with the manifests, and then the games to import");
}
const entries = z.array(z.unknown()).parse(JSON.parse(await readFile(file, "utf8")));

const { databaseUrl, logLevel } = readMigrationConfig(process.env);
const logger = createLogger(logLevel);
const database = createDatabase({
  url: databaseUrl,
  onError: (error) => logger.warn({ err: error }, "database connection lost"),
});

try {
  for (const gameId of gameIds) {
    // One after the other, so that the lines have the order of the names.
    // oxlint-disable-next-line no-await-in-loop
    const result = await importGame({ database, clock: () => new Date() }, entries, gameId);
    console.log(`${gameId}: ${result.status}`);
    if (result.status === "invalid") console.error(result.problem);
    if (result.status === "invalid" || result.status === "unknown") process.exitCode = 1;
  }
} finally {
  await database.destroy();
}

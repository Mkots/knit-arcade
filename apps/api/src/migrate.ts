import { createDatabase, migrateToLatest } from "@knit-arcade/database";
import { pino } from "pino";

import { readMigrationConfig } from "./config.ts";
import { describeFailure } from "./migration-failure.ts";

// Runs once before the API of the same image starts, with a role that may change the schema.
// [impl:production-infrastructure/fr-012#1]
const { databaseUrl, logLevel } = readMigrationConfig(process.env);
const logger = pino({ level: logLevel });
const database = createDatabase({
  url: databaseUrl,
  onError: (error) => logger.warn({ err: error }, "database connection lost"),
});

try {
  logger.info({ applied: await migrateToLatest(database) }, "the schema is current");
} catch (error) {
  logger.fatal({ failure: describeFailure(error) }, "the schema was not changed");
  process.exitCode = 1;
} finally {
  await database.destroy();
}

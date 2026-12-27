import { parseArgs } from "node:util";

import { createDatabase } from "@knit-arcade/database";
import { z } from "zod";

import { readMigrationConfig } from "./config.ts";
import { createLogger } from "./logger.ts";
import { describeFailure } from "./migration-failure.ts";
import { settledSessions } from "./modules/game-sessions/index.ts";
import { rebuildStatistics } from "./modules/player-profile/index.ts";

// Calculates the statistics of all players again, or those of one: `--account <id>`. It can run beside the API.
const { values } = parseArgs({ options: { account: { type: "string" } } });
const accountId = z.uuid("Name the account by its identifier").optional().parse(values.account);

const { databaseUrl, logLevel } = readMigrationConfig(process.env);
const logger = createLogger(logLevel);
const database = createDatabase({
  url: databaseUrl,
  onError: (error) => logger.warn({ err: error }, "database connection lost"),
});

try {
  await rebuildStatistics({ database, logger, settledSessions }, accountId);
} catch (error) {
  logger.fatal({ failure: describeFailure(error) }, "the statistics were not rebuilt");
  process.exitCode = 1;
} finally {
  await database.destroy();
}

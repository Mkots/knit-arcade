import { serve } from "@hono/node-server";
import { createDatabase } from "@knit-arcade/database";
import { Valkey } from "iovalkey";
import { sql } from "kysely";
import { pino } from "pino";

import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";
import { startErrorReports } from "./error-reports.ts";
import { createInternalApp } from "./internal-server.ts";
import {
  applyShippedDefinitions,
  type DefinitionKind,
  settingsKind,
} from "./modules/administration/index.ts";
import { createShutdown } from "./shutdown.ts";

const config = readConfig(process.env);
const logger = pino({ level: config.logLevel });
const errorReports = startErrorReports(config.reports);

const database = createDatabase({
  url: config.databaseUrl,
  onError: (error) => logger.warn({ err: error }, "database connection lost"),
});

const valkey = new Valkey(config.valkeyUrl, {
  maxRetriesPerRequest: 1,
  // Replaces a connection that went silent without being closed.
  socketTimeout: 3000,
});
valkey.on("error", (error: Error) => logger.warn({ err: error }, "valkey connection lost"));

const app = createApp({
  logger,
  webOrigin: config.webOrigin,
  reportError: errorReports.report,
  probes: {
    database: () => sql`select 1`.execute(database),
    valkey: () => valkey.ping(),
  },
});

const clock = () => new Date();
/** Everything that the CMS can publish. Each module adds its kinds. */
const kinds: readonly DefinitionKind[] = [settingsKind];
const internalApp = createInternalApp({
  logger,
  database,
  clock,
  kinds,
  proofKeys: config.proofKeys,
  reportError: errorReports.report,
});

const internalServer = serve(
  { fetch: internalApp.fetch, hostname: config.internal.host, port: config.internal.port },
  ({ port }) => logger.info({ port }, "listening internally"),
);
const server = serve({ fetch: app.fetch, port: config.port }, ({ port }) => {
  logger.info({ port }, "listening");
});
void applyShippedDefinitions({ database, clock, logger }, kinds);

const shutdown = createShutdown({
  logger,
  exit: (code) => process.exit(code),
  steps: [
    // Waits for the requests in progress.
    () =>
      Promise.all(
        [server, internalServer].map((one) => new Promise((resolve) => one.close(resolve))),
      ),
    () => database.destroy(),
    () => {
      valkey.disconnect();
      return Promise.resolve();
    },
    errorReports.close,
  ],
});
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());

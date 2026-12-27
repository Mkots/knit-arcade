import { serve } from "@hono/node-server";
import { domainEventPayloads } from "@knit-arcade/contracts";
import { createDatabase } from "@knit-arcade/database";
import { Valkey } from "iovalkey";
import { sql } from "kysely";
import { pino } from "pino";

import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";
import { startErrorReports } from "./error-reports.ts";
import { startInternalServer } from "./internal-server.ts";
import { createOutbox } from "./modules/outbox/index.ts";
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

const outbox = createOutbox({
  database,
  logger,
  now: () => new Date(),
  payloads: domainEventPayloads,
});

const app = createApp({
  logger,
  webOrigin: config.webOrigin,
  reportError: errorReports.report,
  probes: {
    database: () => sql`select 1`.execute(database),
    valkey: () => valkey.ping(),
  },
});

const server = serve({ fetch: app.fetch, port: config.port }, ({ port }) => {
  logger.info({ port }, "listening");
});

const internalServer = startInternalServer({
  ...config.internal,
  logger,
  reportError: errorReports.report,
});
outbox.start();

const shutdown = createShutdown({
  logger,
  exit: (code) => process.exit(code),
  steps: [
    // Waits for the requests in progress.
    () => new Promise((resolve) => server.close(resolve)),
    internalServer.stop,
    // Waits for the deliveries in progress.
    outbox.stop,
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

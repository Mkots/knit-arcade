import { serve } from "@hono/node-server";
import { createDatabase } from "@knit-arcade/database";
import { Valkey } from "iovalkey";
import { sql } from "kysely";
import { pino } from "pino";

import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";
import { createShutdown } from "./shutdown.ts";

const config = readConfig(process.env);
const logger = pino({ level: config.logLevel });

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
  probes: {
    database: () => sql`select 1`.execute(database),
    valkey: () => valkey.ping(),
  },
});

const server = serve({ fetch: app.fetch, port: config.port }, ({ port }) => {
  logger.info({ port }, "listening");
});

const shutdown = createShutdown({
  logger,
  exit: (code) => process.exit(code),
  steps: [
    // Waits for the requests in progress.
    () => new Promise((resolve) => server.close(resolve)),
    () => database.destroy(),
    () => {
      valkey.disconnect();
      return Promise.resolve();
    },
  ],
});
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());

import { randomBytes } from "node:crypto";

import { serve } from "@hono/node-server";
import { domainEventPayloads } from "@knit-arcade/contracts";
import { createDatabase } from "@knit-arcade/database";
import { Valkey } from "iovalkey";
import { sql } from "kysely";

import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";
import { createDefinitionModules } from "./definition-modules.ts";
import { startErrorReports } from "./error-reports.ts";
import { startInternalServer } from "./internal-server.ts";
import { createLogger } from "./logger.ts";
import { createMailer } from "./mailer.ts";
import { applyShippedDefinitions } from "./modules/administration/index.ts";
import {
  createGameSessions,
  hasOpenSessions,
  sessionsParticipant,
} from "./modules/game-sessions/index.ts";
import { createIdentity } from "./modules/identity/index.ts";
import { createOutbox } from "./modules/outbox/index.ts";
import {
  createBooksCheck,
  createWallet,
  createWalletRoutes,
  type SubjectNames,
} from "./modules/wallet/index.ts";
import { createShutdown } from "./shutdown.ts";

const config = readConfig(process.env);
const logger = createLogger(config.logLevel);
const errorReports = startErrorReports(config.reports);

const clock = () => new Date();

const database = createDatabase({
  url: config.databaseUrl,
  onError: (error) => logger.warn({ err: error }, "database connection lost"),
  silenceLimitMs: 30_000,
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
  now: clock,
  payloads: domainEventPayloads,
});

const { gameCatalog, kinds } = createDefinitionModules({ database, logger, clock, config });

/** What the history of a wallet calls its games. Tournaments (021) and items (015) add their lines. */
const names: SubjectNames = {
  game: async (tx, ids) => {
    const games = await gameCatalog.gameTitles(tx, ids);
    return new Map(Array.from(games, ([id, { title }]) => [id, title]));
  },
};
const wallet = createWallet({ clock, names });

if (config.mail === undefined) logger.warn("no mail server is set, so emails wait");
const identity = createIdentity({
  database,
  valkey,
  clock,
  random: randomBytes,
  logger,
  reportError: errorReports.report,
  webOrigin: config.webOrigin,
  mailer: config.mail && createMailer(config.mail),
  // The modules with data of players, in the order of their locks. Others follow the wallet.
  participants: [wallet.walletParticipant, sessionsParticipant],
  // Every part is open until the module for the administration brings `requirePartOpen` (023, T049).
  requirePartOpen: () => Promise.resolve(),
  grantEmailBonus: wallet.grantEmailBonus,
  publish: outbox.publish,
});

const walletRoutes = createWalletRoutes({
  database,
  clock,
  logger,
  names,
  requireActiveAccount: (tx, accountId) => identity.accounts.requireActiveAccount(tx, accountId),
  hasOpenSessions,
});
const gameSessions = createGameSessions({
  database,
  clock,
  logger,
  reportError: errorReports.report,
  accounts: identity.accounts,
  wallet,
  catalog: gameCatalog,
  // Every part is open until the module for the administration brings `requirePartOpen` (023, T049).
  requirePartOpen: () => Promise.resolve(),
  // There are no tournaments yet (021), so none of them is running.
  guard: {
    hold: () => Promise.resolve({ status: "refused", reason: "not_running" }),
    check: () => false,
  },
  // In this order: loyalty (009), progression (011), tournaments (021). Each module adds its own.
  participants: [],
  publish: outbox.publish,
  wake: outbox.wake,
  ticketKey: config.ticketKey,
  gameServerCredential: config.gameServerCredential,
});
const booksCheck = createBooksCheck({
  database,
  clock,
  logger,
  reportError: errorReports.report,
});

const app = createApp({
  logger,
  webOrigin: config.webOrigin,
  reportError: errorReports.report,
  probes: {
    database: () => sql`select 1`.execute(database),
    valkey: () => valkey.ping(),
  },
  platform: {
    gatewayKeys: config.gatewayKeys,
    authenticate: identity.authenticate,
    routes: [identity.routes, walletRoutes, gameCatalog.routes, gameSessions.routes],
  },
});

const server = serve({ fetch: app.fetch, port: config.port }, ({ port }) => {
  logger.info({ port }, "listening");
});

const internalServer = startInternalServer({
  ...config.internal,
  logger,
  database,
  clock,
  kinds,
  proofKeys: config.proofKeys,
  reportError: errorReports.report,
  reportRoutes: gameSessions.reportRoutes,
});
outbox.start();
booksCheck.start();
gameSessions.start();
void applyShippedDefinitions({ database, clock, logger }, kinds);
void gameCatalog.warnAboutUntrustedGames();

const shutdown = createShutdown({
  logger,
  exit: (code) => process.exit(code),
  steps: [
    // Waits for the requests in progress.
    () => new Promise((resolve) => server.close(resolve)),
    internalServer.stop,
    gameSessions.stop,
    // Waits for the deliveries in progress.
    outbox.stop,
    identity.stop,
    booksCheck.stop,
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

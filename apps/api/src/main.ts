import { randomBytes } from "node:crypto";

import { serve } from "@hono/node-server";
import { domainEventPayloads } from "@knit-arcade/contracts";
import { createDatabase } from "@knit-arcade/database";
import { Valkey } from "iovalkey";
import { sql } from "kysely";

import { createAccountParticipants } from "./account-participants.ts";
import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";
import { createDefinitionModules } from "./definition-modules.ts";
import { startErrorReports } from "./error-reports.ts";
import { startInternalServer } from "./internal-server.ts";
import { createLogger } from "./logger.ts";
import { createMailer } from "./mailer.ts";
import {
  type AdminOperations,
  applyShippedDefinitions,
  requirePartOpen,
  startRetention,
} from "./modules/administration/index.ts";
import { createDailyQuests } from "./modules/daily-quests/index.ts";
import { createDailyRewards } from "./modules/daily-rewards/index.ts";
import { createExchange } from "./modules/exchange/index.ts";
import { createGameSessions, hasOpenSessions } from "./modules/game-sessions/index.ts";
import { createGameStorageRoutes } from "./modules/game-storage/index.ts";
import { createIdentity } from "./modules/identity/index.ts";
import { createLoyalty } from "./modules/loyalty/index.ts";
import { createOutbox } from "./modules/outbox/index.ts";
import { createPlayerProfile } from "./modules/player-profile/index.ts";
import { createProgression, levelOf } from "./modules/progression/index.ts";
import { createSeasonRoutes, ensureSeasons, seasonOf } from "./modules/seasons/index.ts";
import {
  createShop,
  DEFAULT_ITEMS,
  ITEM_PRICES,
  itemsById,
  ownedItems,
  ownsItem,
  presentItem,
} from "./modules/shop/index.ts";
import {
  createBooksCheck,
  createWallet,
  createWalletRoutes,
  type SubjectNames,
} from "./modules/wallet/index.ts";
import { unavailable } from "./refusal.ts";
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

const { gameCatalog, content, runningSeason, kinds } = createDefinitionModules({
  database,
  logger,
  clock,
  config,
});

/** What the history of a wallet calls its games. Tournaments (021) add their line. */
const names: SubjectNames = {
  game: async (tx, ids) => {
    const games = await gameCatalog.gameTitles(tx, ids);
    return new Map(Array.from(games, ([id, { title }]) => [id, title]));
  },
  item: async (tx, ids) => {
    const items = await itemsById(tx, ids);
    return new Map(Array.from(items, ([id, { name }]) => [id, name]));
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
  participants: createAccountParticipants({ wallet: wallet.walletParticipant, clock }),
  requirePartOpen,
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
const shop = createShop({
  database,
  clock,
  logger,
  mediaUrl: config.mediaUrl,
  webOrigin: config.webOrigin,
  requireActiveAccount: (tx, accountId) => identity.accounts.requireActiveAccount(tx, accountId),
  requirePartOpen,
  lockWallets: wallet.lockWallets,
  balances: wallet.balances,
  post: wallet.post,
});
const dailyRewards = createDailyRewards({
  database,
  clock,
  logger,
  mediaUrl: config.mediaUrl,
  requireActiveAccount: (tx, accountId) => identity.accounts.requireActiveAccount(tx, accountId),
  lockAccount: (tx, accountId) => identity.accounts.lockAccount(tx, accountId),
  lockWallets: wallet.lockWallets,
  balances: wallet.balances,
  post: wallet.post,
  grantItem: shop.grantItem,
});
const progression = createProgression({
  database,
  clock,
  logger,
  reportError: errorReports.report,
  lockAccount: (tx, accountId) => identity.accounts.lockAccount(tx, accountId),
  lockWallets: wallet.lockWallets,
  publish: outbox.publish,
  grantBundle: dailyRewards.grantBundle,
  presentItem: (item, locale) => presentItem(item, config, locale),
});
for (const consumer of progression.consumers) outbox.subscribe(consumer);
const loyalty = createLoyalty({
  database,
  clock,
  logger,
  reportError: errorReports.report,
  lockAccount: (tx, accountId) => identity.accounts.lockAccount(tx, accountId),
  lockWallets: wallet.lockWallets,
  post: wallet.post,
  levelOf,
});
for (const consumer of loyalty.consumers) outbox.subscribe(consumer);
const dailyQuests = createDailyQuests({
  database,
  clock,
  logger,
  requireActiveAccount: (tx, accountId) => identity.accounts.requireActiveAccount(tx, accountId),
  lockAccount: (tx, accountId) => identity.accounts.lockAccount(tx, accountId),
  publishedGames: (tx) => gameCatalog.publishedGames(tx),
  gameTitles: gameCatalog.gameTitles,
  grantBundle: dailyRewards.grantBundle,
  awardXp: progression.awardXp,
});
for (const consumer of dailyQuests.consumers) outbox.subscribe(consumer);
const gameSessions = createGameSessions({
  database,
  clock,
  logger,
  reportError: errorReports.report,
  accounts: identity.accounts,
  wallet,
  catalog: gameCatalog,
  requirePartOpen,
  // There are no tournaments yet (021), so none of them is running.
  guard: {
    hold: () => Promise.resolve({ status: "refused", reason: "not_running" }),
    check: () => false,
  },
  // In this order: loyalty, progression, tournaments (021). Each module adds its own.
  participants: [loyalty.settlementParticipant, progression.settlementParticipant],
  publish: outbox.publish,
  wake: outbox.wake,
  ticketKey: config.ticketKey,
  gameServerCredential: config.gameServerCredential,
});
const exchange = createExchange({
  database,
  clock,
  requireActiveAccount: (tx, accountId) => identity.accounts.requireActiveAccount(tx, accountId),
  requirePartOpen,
  lockWallets: wallet.lockWallets,
  balances: wallet.balances,
  post: wallet.post,
  prices: ITEM_PRICES,
});
/** For what a module that does not exist yet will do. The CMS shows that it is not possible at the moment. */
const notYet = () => Promise.reject(unavailable());
const operations: AdminOperations = {
  ...identity.accounts,
  balances: wallet.balances,
  adjustBalance: wallet.adjustBalance,
  transactionsForAdmin: wallet.transactionsForAdmin,
  sessionsForAdmin: gameSessions.sessionsForAdmin,
  cancelTournament: notYet, // 021
  levelOf: (tx, accountId) => levelOf(tx, accountId, seasonOf(clock())),
};
const playerProfile = createPlayerProfile({
  database,
  clock,
  logger,
  accounts: identity.accounts,
  items: {
    defaults: DEFAULT_ITEMS,
    byId: itemsById,
    owned: ownedItems,
    owns: ownsItem,
    present: (item, locale) => presentItem(item, config, locale),
  },
  gameTitles: gameCatalog.gameTitles,
  runningSeason,
  levelOf,
  highestTiers: () => Promise.resolve([]), // 012. Without achievements, nobody has unlocked one.
});
for (const consumer of playerProfile.consumers) outbox.subscribe(consumer);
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
    routes: [
      identity.routes,
      walletRoutes,
      gameCatalog.routes,
      gameSessions.routes,
      content.routes,
      shop.routes,
      exchange.routes,
      playerProfile.routes,
      dailyRewards.routes,
      loyalty.routes,
      progression.routes,
      dailyQuests.routes,
      createSeasonRoutes({ database, clock }),
      createGameStorageRoutes({
        database,
        clock,
        gameTitles: gameCatalog.gameTitles,
        requireActiveAccount: (tx, accountId) =>
          identity.accounts.requireActiveAccount(tx, accountId),
      }),
    ],
  },
});

// Without the database, the API starts all the same and waits for it.
await ensureSeasons(database, clock()).catch((error: unknown) => {
  logger.error({ err: error }, "the seasons were not completed");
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
  operations,
  proofKeys: config.proofKeys,
  reportError: errorReports.report,
  reportRoutes: gameSessions.reportRoutes,
});
outbox.start();
booksCheck.start();
gameSessions.start();
loyalty.start();
content.start();
const retention = startRetention({ database, clock, logger });
const questRemoval = dailyQuests.start();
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
    loyalty.stop,
    // Waits for the deliveries in progress.
    outbox.stop,
    identity.stop,
    booksCheck.stop,
    () => Promise.resolve(content.stop()),
    retention.stop,
    questRemoval.stop,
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

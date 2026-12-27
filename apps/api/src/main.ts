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
import { createAchievements, highestTiers } from "./modules/achievements/index.ts";
import {
  type AdminOperations,
  applyShippedDefinitions,
  requirePartOpen,
  startRetention,
} from "./modules/administration/index.ts";
import { createDailyQuests } from "./modules/daily-quests/index.ts";
import { createDailyRewards } from "./modules/daily-rewards/index.ts";
import { createExchange } from "./modules/exchange/index.ts";
import {
  createGameSessions,
  hasOpenSessions,
  settledSessionCount,
  settledSessions,
} from "./modules/game-sessions/index.ts";
import { createGameStorageRoutes } from "./modules/game-storage/index.ts";
import { createIdentity } from "./modules/identity/index.ts";
import { createLeaderboards, seasonOrder } from "./modules/leaderboards/index.ts";
import { createLoyalty } from "./modules/loyalty/index.ts";
import { createOutbox, hasPendingEvents } from "./modules/outbox/index.ts";
import { createPlayerProfile } from "./modules/player-profile/index.ts";
import { createProgression, levelOf, seasonStandings } from "./modules/progression/index.ts";
import {
  createSeasonClosing,
  createSeasonRoutes,
  ensureSeasons,
  seasonOf,
} from "./modules/seasons/index.ts";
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
  attempts,
  createTournaments,
  hasOpenTournaments,
  tournamentNames,
} from "./modules/tournaments/index.ts";
import {
  createBooksCheck,
  createWallet,
  createWalletRoutes,
  type SubjectNames,
} from "./modules/wallet/index.ts";
import { createWebVitals } from "./modules/web-vitals/index.ts";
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

/** What the history of a wallet calls its games. */
const names: SubjectNames = {
  game: async (tx, ids) => {
    const games = await gameCatalog.gameTitles(tx, ids);
    return new Map(Array.from(games, ([id, { title }]) => [id, title]));
  },
  item: async (tx, ids) => {
    const items = await itemsById(tx, ids);
    return new Map(Array.from(items, ([id, { name }]) => [id, name]));
  },
  tournament: tournamentNames,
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
const achievements = createAchievements({
  database,
  clock,
  logger,
  mediaUrl: config.mediaUrl,
  lockAccount: (tx, accountId) => identity.accounts.lockAccount(tx, accountId),
  publishedGames: (tx) => gameCatalog.publishedGames(tx),
  grantBundle: dailyRewards.grantBundle,
  awardXp: progression.awardXp,
});
for (const consumer of achievements.consumers) outbox.subscribe(consumer);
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
  guard: attempts.guard,
  // In this order: loyalty, progression, tournaments. Each module adds its own.
  participants: [
    loyalty.settlementParticipant,
    progression.settlementParticipant,
    attempts.participant,
  ],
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
  highestTiers,
});
for (const consumer of playerProfile.consumers) outbox.subscribe(consumer);
const tournaments = createTournaments({
  database,
  clock,
  logger,
  reportError: errorReports.report,
  valkey,
  mediaUrl: config.mediaUrl,
  accounts: identity.accounts,
  wallet,
  gameTitles: gameCatalog.gameTitles,
  publicPlayers: playerProfile.publicPlayers,
  sessions: { settledSessionCount, hasOpenSessions },
  requirePartOpen,
  publish: outbox.publish,
  wake: outbox.wake,
});
const operations: AdminOperations = {
  ...identity.accounts,
  balances: wallet.balances,
  adjustBalance: wallet.adjustBalance,
  transactionsForAdmin: wallet.transactionsForAdmin,
  sessionsForAdmin: gameSessions.sessionsForAdmin,
  cancelTournament: tournaments.cancelTournament,
  levelOf: (tx, accountId) => levelOf(tx, accountId, seasonOf(clock())),
};
const leaderboards = createLeaderboards({
  database,
  valkey,
  clock,
  logger,
  accounts: identity.accounts,
  publicPlayers: playerProfile.publicPlayers,
  gameTitles: gameCatalog.gameTitles,
  settledSessions,
});
for (const consumer of leaderboards.consumers) outbox.subscribe(consumer);
const seasonClosing = createSeasonClosing({
  database,
  clock,
  logger,
  reportError: errorReports.report,
  conditions: {
    sessions: (tx, end) => hasOpenSessions(tx, { chargedBefore: end }),
    // One that ends exactly with the season belongs to it.
    tournaments: (tx, end) => hasOpenTournaments(tx, { endedUntil: end }),
    events: (tx, end) => hasPendingEvents(tx, { occurredBefore: end }),
  },
  standings: seasonStandings,
  order: seasonOrder,
  blockedAccounts: (tx, instant) => identity.accounts.blockedAccounts(tx, instant),
  publish: outbox.publish,
  wake: outbox.wake,
});
const booksCheck = createBooksCheck({
  database,
  clock,
  logger,
  reportError: errorReports.report,
});

const webVitals = createWebVitals({ database, clock, logger });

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
    anonymousRoutes: [webVitals.routes],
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
      tournaments.routes,
      leaderboards.routes,
      achievements.routes,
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
tournaments.start();
seasonClosing.start();
content.start();
leaderboards.start();
achievements.start();
const retention = startRetention({ database, clock, logger });
const questRemoval = dailyQuests.start();
const visitRemoval = webVitals.start();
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
    tournaments.stop,
    seasonClosing.stop,
    // Waits for the deliveries in progress.
    outbox.stop,
    leaderboards.stop,
    identity.stop,
    booksCheck.stop,
    achievements.stop,
    () => Promise.resolve(content.stop()),
    retention.stop,
    questRemoval.stop,
    visitRemoval.stop,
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

import { randomUUID } from "node:crypto";

import { createAchievementKind, createAchievements } from "@knit-arcade/api/achievements";
import { applyShippedDefinitions, publishDefinition } from "@knit-arcade/api/administration";
import { createDailyQuests, createQuestTemplateKind } from "@knit-arcade/api/daily-quests";
import { createDailyRewards } from "@knit-arcade/api/daily-rewards";
import {
  hasOpenSessions,
  settledSessionCount,
  settledSessions,
} from "@knit-arcade/api/game-sessions";
import { createLeaderboards, seasonOrder } from "@knit-arcade/api/leaderboards";
import { createLoyalty } from "@knit-arcade/api/loyalty";
import { hasPendingEvents } from "@knit-arcade/api/outbox";
import { createPlayerProfile, createProfileParticipant } from "@knit-arcade/api/player-profile";
import {
  createLevelTrackKind,
  createProgression,
  levelOf,
  levelTracks,
  seasonStandings,
} from "@knit-arcade/api/progression";
import {
  createSeasonClosing,
  createSeasonKind,
  createSeasonRoutes,
  ensureSeasons,
  runningSeason,
  type SeasonClosingOptions,
} from "@knit-arcade/api/seasons";
import {
  createItemKind,
  createShop,
  DEFAULT_ITEMS,
  itemsById,
  ownedItems,
  ownsItem,
  presentItem,
} from "@knit-arcade/api/shop";
import {
  attempts,
  createTournamentKind,
  createTournaments,
  hasOpenTournaments,
} from "@knit-arcade/api/tournaments";
import {
  type BoosterKind,
  type JsonValue,
  progressionSchema,
  seasonAnswerSchema,
  seasonRankingSchema,
  seasonResultsSchema,
} from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import { getValkeyUrl, startValkey } from "@knit-arcade/test-services";
import { Valkey } from "iovalkey";
import { sql } from "kysely";
import { expect } from "vitest";

import type { createCatalog } from "./game-sessions/catalog.ts";
import { describeSettledRow } from "./game-sessions/charge.ts";
import { startSessions } from "./game-sessions/fixture.ts";
import { describeSettlement } from "./game-sessions/test-database.ts";
import { readAnnouncements, readResults } from "./season-fixture.ts";
import { describeItem, MEDIA_URL, WEB_ORIGIN } from "./shop-support.ts";
import { describePayout, describeStitches, type Neighbours } from "./wallet/fixture.ts";

type Catalog = ReturnType<typeof createCatalog>["catalog"];

const LONG_AFTER = new Date("2100-01-01T00:00:00.000Z");

/** Every module that has something to do with a season, put together as in the composition root. */
function connectModules(neighbours: Neighbours, catalog: Catalog, valkey: Valkey) {
  const { accounts, wallet, outbox, database, clock, logger, reportError } = neighbours;
  const shared = {
    database,
    clock,
    logger,
    reportError,
    accounts,
    wallet,
    valkey,
    mediaUrl: MEDIA_URL,
    webOrigin: WEB_ORIGIN,
    requirePartOpen: () => Promise.resolve(),
    requireActiveAccount: (tx: Transaction, accountId: string) =>
      accounts.requireActiveAccount(tx, accountId),
    lockAccount: (tx: Transaction, accountId: string) => accounts.lockAccount(tx, accountId),
    lockWallets: wallet.lockWallets,
    balances: wallet.balances,
    post: wallet.post,
    publish: outbox.publish,
    wake: outbox.wake,
    publishedGames: (tx: Database) => catalog.publishedGames(tx),
    gameTitles: catalog.gameTitles,
    presentItem: (item: Parameters<typeof presentItem>[0], locale: string) =>
      presentItem(item, { mediaUrl: MEDIA_URL, webOrigin: WEB_ORIGIN }, locale),
  };
  const shop = createShop(shared);
  const { grantBundle, routes: rewardRoutes } = createDailyRewards({
    ...shared,
    grantItem: shop.grantItem,
  });
  const progression = createProgression({ ...shared, grantBundle });
  const loyalty = createLoyalty({ ...shared, levelOf });
  const achievements = createAchievements({
    ...shared,
    grantBundle,
    awardXp: progression.awardXp,
  });
  const quests = createDailyQuests({ ...shared, grantBundle, awardXp: progression.awardXp });
  const profile = createPlayerProfile({
    ...shared,
    items: {
      defaults: DEFAULT_ITEMS,
      byId: itemsById,
      owned: ownedItems,
      owns: ownsItem,
      present: shared.presentItem,
    },
    runningSeason,
    levelOf,
    highestTiers: () => Promise.resolve([]),
  });
  const { publicPlayers } = profile;
  const tournaments = createTournaments({
    ...shared,
    publicPlayers,
    sessions: { settledSessionCount, hasOpenSessions },
  });
  const leaderboards = createLeaderboards({ ...shared, publicPlayers, settledSessions });
  const closingOptions: SeasonClosingOptions = {
    ...shared,
    conditions: {
      sessions: (tx, end) => hasOpenSessions(tx, { chargedBefore: end }),
      tournaments: (tx, end) => hasOpenTournaments(tx, { endedUntil: end }),
      events: (tx, end) => hasPendingEvents(tx, { occurredBefore: end }),
    },
    standings: seasonStandings,
    order: seasonOrder,
    blockedAccounts: (tx, instant) => accounts.blockedAccounts(tx, instant),
  };
  return {
    grantBundle,
    loyalty,
    tournaments,
    closingOptions,
    participants: [
      loyalty.settlementParticipant,
      progression.settlementParticipant,
      attempts.participant,
    ],
    consumers: [progression, loyalty, achievements, quests, profile, leaderboards].flatMap(
      ({ consumers }) => consumers,
    ),
    routes: [
      shop.routes,
      rewardRoutes,
      progression.routes,
      loyalty.routes,
      achievements.routes,
      quests.routes,
      profile.routes,
      tournaments.routes,
      leaderboards.routes,
      createSeasonRoutes(shared),
    ],
    kinds: {
      item: createItemKind(shared),
      "level-track": createLevelTrackKind(shared),
      season: createSeasonKind({ clock, levelTracks }),
      achievement: createAchievementKind({ ...shared, games: catalog }),
      "quest-template": createQuestTemplateKind(shared),
      tournament: createTournamentKind(shared),
    },
  };
}

/** The platform with all real modules around a season. The clock, the closing and the tournaments only move when the test says so. */
export async function startWholePlatform() {
  await using stack = new AsyncDisposableStack();
  const container = await startValkey();
  stack.defer(async () => {
    await container.stop();
  });
  const valkey = new Valkey(getValkeyUrl(container), { maxRetriesPerRequest: 1 });
  valkey.on("error", () => {});
  stack.defer(() => valkey.disconnect());

  let modules: ReturnType<typeof connectModules> | undefined;
  const platform = await startSessions({
    join: (parts, catalog) => {
      modules = connectModules(parts, catalog, valkey);
      const { participants, routes: all, consumers } = modules;
      for (const consumer of consumers) parts.outbox.subscribe(consumer);
      const [routes, ...others] = all;
      if (routes === undefined) throw new Error("There are no routes");
      for (const more of others) routes.route("/", more);
      return { guard: attempts.guard, participants, routes };
    },
  });
  stack.use(platform);
  if (modules === undefined) throw new Error("The modules were not created");
  const { grantBundle, kinds, closingOptions, tournaments, loyalty } = modules;
  stack.defer(loyalty.stop);
  const { database, clock, logger, run, request, outbox } = platform;
  await applyShippedDefinitions({ database, clock, logger }, Object.values(kinds));
  await ensureSeasons(database, clock());
  const closing = createSeasonClosing(closingOptions);
  const profileParticipant = createProfileParticipant({
    items: { defaults: DEFAULT_ITEMS, byId: itemsById },
  });

  const read = async (path: string, player?: string): Promise<unknown> => {
    const { status, body } = await request("GET", path, {
      ...(player !== undefined && { player }),
    });
    if (status !== 200) throw new Error(`${path} answered ${status}: ${JSON.stringify(body)}`);
    return body;
  };
  const isPending = () => run((tx) => hasPendingEvents(tx, { occurredBefore: LONG_AFTER }));

  const owned = stack.move();
  return {
    ...platform,
    closing,
    closingOptions,
    tournaments,
    loyalty,
    moveTo: (instant: string): void => clock.moveTo(new Date(instant)),
    /** A new player with a profile, beads and stitches. */
    addPlayer: async ({ beads = 5000, stitches = 0, sessions = 0 } = {}): Promise<string> => {
      const accountId = await platform.createPlayer();
      await run(async (tx) => {
        await profileParticipant.accountCreated?.(tx, { accountId, registeredAt: clock() });
      });
      await platform.post(describePayout(accountId, beads));
      if (stitches > 0) await platform.post(describeStitches(accountId, stitches));
      // From a time without seasons. They only open the way to tournaments.
      const past = new Date("2026-12-10T12:00:00.000Z");
      const rows = Array.from({ length: sessions }, () =>
        describeSettledRow(accountId, describeSettlement(past, past)),
      );
      if (rows.length > 0)
        await database.insertInto("platform.game_session").values(rows).execute();
      return accountId;
    },
    /** Publishes a definition that has to be accepted, and returns its identifier. */
    define: async (kind: keyof typeof kinds, document: object): Promise<string> => {
      const id = randomUUID();
      const content: JsonValue = JSON.parse(JSON.stringify(document));
      const result = await publishDefinition(
        { database, clock },
        { kind: kinds[kind], id, version: 1, document: content, actor: null },
      );
      if (result.status !== "accepted") throw new Error(JSON.stringify(result));
      return id;
    },
    describeItem,
    buy: (player: string, itemId: string, key: string = randomUUID()) =>
      request("POST", `/v1/shop/${itemId}/purchase`, { player, key, body: { price: 1500 } }),
    enter: async (player: string, tournamentId: string): Promise<void> => {
      const path = `/v1/tournaments/${tournamentId}/entry`;
      const body = { confirmedEntryBeads: 100 };
      const { status } = await request("POST", path, { player, key: randomUUID(), body });
      if (status !== 201) throw new Error(`The entry answered ${status}`);
    },
    /** A session that the player pays for and plays. The caller decides about its end. */
    begin: async (player: string, change: object = {}) => {
      const { session } = await platform.start(player, change);
      const server = platform.createServer(session.id);
      const { status } = await server.start();
      if (status !== 200) throw new Error(`The start answered ${status}`);
      return { id: session.id, server };
    },
    giveBooster: (accountId: string, booster: BoosterKind) =>
      run((tx) =>
        grantBundle(tx, {
          accountId,
          source: "quest",
          sourceKey: randomUUID(),
          bundle: { beads: 0, stitches: 0, boosters: [booster], items: [] },
          occurredAt: clock(),
        }),
      ),
    /** Resolves when every event so far had its effect, also those that followed from others. */
    untilDelivered: () => expect.poll(isPending, { timeout: 30_000 }).toBe(false),
    read,
    readProgression: async (player: string) =>
      progressionSchema.parse(await read("/v1/progression", player)),
    readRanking: async (player: string, seasonId?: string) =>
      seasonRankingSchema.parse(
        await read(
          `/v1/leaderboards/season${seasonId === undefined ? "" : `?season=${seasonId}`}`,
          player,
        ),
      ),
    readSeason: async () => seasonAnswerSchema.parse(await read("/v1/season")),
    readPast: async (player: string) =>
      seasonResultsSchema.parse(await read("/v1/season/results", player)).results,
    readWaiting: async (id: string) => {
      const season = await database
        .selectFrom("platform.season")
        .select(["finalized_at", "waiting_for"])
        .where("id", "=", id)
        .executeTakeFirstOrThrow();
      return season.finalized_at === null ? season.waiting_for : "nothing";
    },
    readResults: (id: string) => readResults(database, id),
    readAnnouncements: () => readAnnouncements(database),
    /** The awards of a player in a season as source and XP, by their instant. */
    readAwards: (accountId: string, seasonId: string) =>
      database
        .selectFrom("platform.xp_award")
        .select(["source", "xp", "booster_permille as booster", "awarded_at as awardedAt"])
        .where("account_id", "=", accountId)
        .where("season_id", "=", seasonId)
        .orderBy("awarded_at")
        .orderBy("source")
        .execute(),
    /** Players with XP in a season, without any event. */
    addStandings: (count: number, seasonId: string) =>
      sql`
        with added as (
          insert into platform.account
            (id, email, email_key, nickname, nickname_key, password_hash, registered_at)
          select id, id || '@example.com', id || '@example.com', 'Purl' || right(id::text, 12),
            'purl' || right(id::text, 12), 'none', ${clock()}
          from (select gen_random_uuid() as id from generate_series(1, ${count})) as fresh
          returning id
        )
        insert into platform.season_progress (account_id, season_id, xp, xp_reached_at)
        select id, ${seasonId}, 1 + row_number() over () % 700, ${clock()} from added`.execute(
        database,
      ),
    [Symbol.asyncDispose]: async () => {
      await outbox.stop();
      await owned.disposeAsync();
    },
  };
}

export type WholePlatform = Awaited<ReturnType<typeof startWholePlatform>>;

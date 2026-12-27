import { randomUUID } from "node:crypto";

import { createAccountParticipants } from "@knit-arcade/api/account-participants";
import {
  createAchievementKind,
  createAchievements,
  highestTiers,
} from "@knit-arcade/api/achievements";
import {
  applyShippedDefinitions,
  publishDefinition,
  requirePartOpen,
} from "@knit-arcade/api/administration";
import { createDailyQuests, createQuestTemplateKind } from "@knit-arcade/api/daily-quests";
import { createDailyRewards } from "@knit-arcade/api/daily-rewards";
import { createExchange } from "@knit-arcade/api/exchange";
import {
  hasOpenSessions,
  settledSessionCount,
  settledSessions,
} from "@knit-arcade/api/game-sessions";
import {
  createLeaderboards,
  type LeaderboardsOptions,
  seasonOrder,
} from "@knit-arcade/api/leaderboards";
import { createLoyalty } from "@knit-arcade/api/loyalty";
import { hasPendingEvents } from "@knit-arcade/api/outbox";
import { createPlayerProfile } from "@knit-arcade/api/player-profile";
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
  ensureSeasons,
  runningSeason,
} from "@knit-arcade/api/seasons";
import {
  createItemKind,
  createShop,
  DEFAULT_ITEMS,
  ITEM_PRICES,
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
  type TournamentsOptions,
} from "@knit-arcade/api/tournaments";
import { type Currency, SESSIONS_BEFORE_ENTRY, tournamentSchema } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import { getValkeyUrl, startValkey } from "@knit-arcade/test-services";
import { Valkey } from "iovalkey";
import { sql } from "kysely";

import { eraseAccount } from "../accounts.ts";
import { describeAchievement } from "../achievements-fixtures.ts";
import { type createCatalog, GAME_ID } from "../game-sessions/catalog.ts";
import { describeSettledRow } from "../game-sessions/charge.ts";
import { SECOND, startSessions } from "../game-sessions/fixture.ts";
import { describeSettlement } from "../game-sessions/test-database.ts";
import { describeItem } from "../shop-support.ts";
import { describeTournament, HOUR } from "../tournament-fixtures.ts";
import type { Neighbours } from "../wallet/fixture.ts";

const ORIGINS = {
  mediaUrl: "https://assets.example/media",
  webOrigin: "https://knit-arcade.example",
};
export const GAMES = [GAME_ID, "memory-grid"] as const;
export const RARITIES = ["common", "common", "rare", "epic"] as const;
const DAY_MS = 24 * HOUR;
const PATIENCE_MS = 20_000;
/** What administrators published. It stays, and everything else belongs to players. */
const DEFINITIONS = [
  "achievement_definition",
  "definition",
  "game",
  "game_category",
  "game_version",
  "item",
  "level_track",
  "quest_template",
];
const ADMINISTRATOR = { administratorId: randomUUID(), name: "Mara" };

type Catalog = ReturnType<typeof createCatalog>["catalog"];
type Store = LeaderboardsOptions["valkey"] & TournamentsOptions["valkey"];

/** Every module that moves value, connected as in `apps/api/src/main.ts`. */
function createModules(parts: Neighbours, gameCatalog: Catalog, valkey: Store) {
  const { accounts, wallet, outbox, ...common } = parts;
  const shared = {
    ...common,
    ...ORIGINS,
    requireActiveAccount: (tx: Transaction, accountId: string) =>
      accounts.requireActiveAccount(tx, accountId),
    lockAccount: (tx: Transaction, accountId: string) => accounts.lockAccount(tx, accountId),
    requirePartOpen,
    lockWallets: wallet.lockWallets,
    balances: wallet.balances,
    post: wallet.post,
    publish: outbox.publish,
    wake: outbox.wake,
    publishedGames: (tx: Database) => gameCatalog.publishedGames(tx),
    gameTitles: gameCatalog.gameTitles,
  };
  const shop = createShop(shared);
  const dailyRewards = createDailyRewards({ ...shared, grantItem: shop.grantItem });
  const { grantBundle } = dailyRewards;
  const progression = createProgression({
    ...shared,
    grantBundle,
    presentItem: (item, locale) => presentItem(item, ORIGINS, locale),
  });
  const { awardXp } = progression;
  const loyalty = createLoyalty({ ...shared, levelOf });
  const achievements = createAchievements({ ...shared, grantBundle, awardXp });
  const dailyQuests = createDailyQuests({ ...shared, grantBundle, awardXp });
  const exchange = createExchange({ ...shared, prices: ITEM_PRICES });
  const playerProfile = createPlayerProfile({
    ...shared,
    accounts,
    items: {
      defaults: DEFAULT_ITEMS,
      byId: itemsById,
      owned: ownedItems,
      owns: ownsItem,
      present: (item, locale) => presentItem(item, ORIGINS, locale),
    },
    runningSeason,
    levelOf,
    highestTiers,
  });
  const { publicPlayers } = playerProfile;
  const tournaments = createTournaments({
    ...shared,
    valkey,
    accounts,
    wallet,
    publicPlayers,
    sessions: { settledSessionCount, hasOpenSessions },
  });
  const createRankings = () =>
    createLeaderboards({ ...shared, valkey, accounts, publicPlayers, settledSessions });
  const leaderboards = createRankings();
  const seasonClosing = createSeasonClosing({
    ...shared,
    conditions: {
      sessions: (tx, end) => hasOpenSessions(tx, { chargedBefore: end }),
      tournaments: (tx, end) => hasOpenTournaments(tx, { endedUntil: end }),
      events: (tx, end) => hasPendingEvents(tx, { occurredBefore: end }),
    },
    standings: seasonStandings,
    order: seasonOrder,
    blockedAccounts: (tx, instant) => accounts.blockedAccounts(tx, instant),
  });
  return {
    loyalty,
    seasonClosing,
    tournaments,
    leaderboards,
    createRankings,
    participants: [
      loyalty.settlementParticipant,
      progression.settlementParticipant,
      attempts.participant,
    ],
    consumers: [
      ...progression.consumers,
      ...loyalty.consumers,
      ...achievements.consumers,
      ...dailyQuests.consumers,
      ...playerProfile.consumers,
      ...leaderboards.consumers,
    ],
    routes: [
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
    ],
  };
}

/** The whole arcade with its real stores. Its clock, its events and its closings only move when the test says so. */
export async function startArcade() {
  await using stack = new AsyncDisposableStack();
  const container = await startValkey();
  stack.defer(async () => {
    await container.stop();
  });
  const valkey = new Valkey(getValkeyUrl(container));
  stack.defer(() => valkey.disconnect());

  let connected: { modules: ReturnType<typeof createModules>; catalog: Catalog } | undefined;
  const platform = stack.use(
    await startSessions({
      join: (parts, catalog) => {
        const modules = createModules(parts, catalog, valkey);
        connected = { modules, catalog };
        const [routes, ...others] = modules.routes;
        if (routes === undefined) throw new Error("There are no routes");
        for (const each of others) routes.route("/", each);
        return { guard: attempts.guard, participants: modules.participants, routes };
      },
    }),
  );
  if (connected === undefined) throw new Error("There are no modules");
  const { modules, catalog } = connected;
  const { database, clock, logger, outbox, run, wallet, accounts, request } = platform;
  for (const consumer of modules.consumers) outbox.subscribe(consumer);
  const { loyalty, seasonClosing } = modules;
  stack.defer(outbox.stop);
  stack.defer(loyalty.stop);
  await platform.publishGame(GAMES[1]);

  const itemKind = createItemKind({ clock, logger });
  const achievementKind = createAchievementKind({ clock, logger, games: catalog });
  const tournamentKind = createTournamentKind({
    clock,
    publishedGames: (tx) => catalog.publishedGames(tx),
  });
  await applyShippedDefinitions({ database, clock, logger }, [
    itemKind,
    createLevelTrackKind({ clock }),
    createQuestTemplateKind({ clock }),
    createSeasonKind({ clock, levelTracks }),
    achievementKind,
  ]);
  const publish = async (
    kind: Parameters<typeof publishDefinition>[1]["kind"],
    document: object,
  ): Promise<string> => {
    const id = randomUUID();
    const definition = { id, version: 1, document: JSON.parse(JSON.stringify(document)) };
    const result = await publishDefinition(
      { database, clock },
      { kind, ...definition, actor: null },
    );
    if (result.status !== "accepted") throw new Error(JSON.stringify(result));
    return id;
  };
  // Tiers that a short sequence reaches.
  await publish(achievementKind, describeAchievement());
  const items: string[] = [];
  for (const rarity of RARITIES) items.push(await publish(itemKind, describeItem({ rarity })));

  const participants = createAccountParticipants({ wallet: wallet.walletParticipant, clock });
  const createPlayer = async (): Promise<string> => {
    const accountId = await platform.createPlayer();
    await run(async (tx) => {
      for (const participant of participants) {
        // The fixture has opened the wallet.
        if (participant.name === wallet.walletParticipant.name) continue;
        await participant.accountCreated?.(tx, { accountId, registeredAt: clock() });
      }
    });
    return accountId;
  };

  const inOneTransaction = async (
    accountId: string,
    change: (tx: Transaction) => Promise<void>,
  ): Promise<void> =>
    run(async (tx) => {
      await accounts.lockAccount(tx, accountId);
      await change(tx);
    });
  /** Sessions of the year before, which nobody rewarded, so that no period of a test has them. */
  const addPastSessions = (accountId: string): Promise<void> =>
    inOneTransaction(accountId, async (tx) => {
      await wallet.lockWallets(tx, [accountId]);
      const before = new Date(clock().getTime() - 400 * DAY_MS);
      for (let count = 0; count < SESSIONS_BEFORE_ENTRY; count += 1) {
        const session = describeSettledRow(accountId, {
          ...describeSettlement(before, before),
          stake: 10,
          continuesApplied: 0,
          spend: 10,
          performance: 0,
          payout: 0,
        });
        await tx
          .insertInto("platform.game_session")
          .values({ ...session, stake: 10 })
          .execute();
        await wallet.post(tx, {
          key: `session:${session.id}:stake`,
          kind: "session_stake",
          reference: { type: "game_session", id: session.id, gameId: session.game_id },
          postings: [
            { side: "player", accountId, currency: "beads", amount: -10 },
            { side: "games", currency: "beads", amount: 10 },
          ],
        });
      }
    });

  /** The corrections of loyalty after a season are work of their own, which an event only wakes. */
  const readOpenWork = async (): Promise<unknown[]> => {
    const deliveries = await database
      .selectFrom("platform.outbox_delivery")
      .select(["consumer", "attempts"])
      .where("consumed_at", "is", null)
      .execute();
    const corrections = await database
      .selectFrom("platform.loyalty_correction_run")
      .select("season_id")
      .where("completed_at", "is", null)
      .execute();
    return [...deliveries, ...corrections];
  };
  const processEvents = async (): Promise<void> => {
    loyalty.start();
    outbox.start();
    try {
      for (const started = Date.now(); ;) {
        const open = await readOpenWork();
        if (open.length === 0) return;
        // A failed delivery waits for the clock, which stands still.
        if (Date.now() - started > PATIENCE_MS) {
          throw new Error(`Events were not delivered: ${JSON.stringify(open)}\n${platform.logs()}`);
        }
        await new Promise((resolve) => {
          setTimeout(resolve, 5);
        });
      }
    } finally {
      await outbox.stop();
      await loyalty.stop();
    }
  };
  /** Everything that a closing leaves behind. */
  const readClosings = async (): Promise<string> => {
    const { rows } = await sql`
      select
        (select json_agg(season order by id) from platform.season) as seasons,
        (select json_agg(result order by season_id, account_id) from platform.season_result as result)
          as results,
        (select count(*) from platform.outbox_event where name = 'season.finalized') as announced,
        (select count(*) from platform.ledger_transaction) as movements`.execute(database);
    return JSON.stringify(rows);
  };

  /** Closes every ended season that waits for nothing, twice at once, and then once more. */
  const closeSeasons = async (): Promise<void> => {
    await Promise.all([seasonClosing.close(), seasonClosing.close()]);
    const closed = await readClosings();
    await seasonClosing.close();
    const again = await readClosings();
    if (again !== closed) throw new Error(`Closing again changed ${closed} to ${again}`);
  };
  const readWaitingSeasons = async (): Promise<string[]> => {
    const rows = await database
      .selectFrom("platform.season")
      .select(["id", "waiting_for as reason"])
      .where("ends_at", "<=", clock())
      .where("finalized_at", "is", null)
      .orderBy("id")
      .execute();
    return rows.map(({ id, reason }) => `${id} for ${reason}`);
  };
  /** Closes all that ended, one after the other, because each waits for the consequences of the one before. */
  const closeAllSeasons = async (): Promise<void> => {
    let before = -1;
    for (;;) {
      await closeSeasons();
      await processEvents();
      const waiting = await readWaitingSeasons();
      if (waiting.length === 0) return;
      if (waiting.length === before) {
        throw new Error(`Seasons wait although nothing is open: ${waiting.join(", ")}`);
      }
      before = waiting.length;
    }
  };

  const owned = stack.move();
  return {
    ...platform,
    ...modules,
    /** Where another part of the platform finds the same accounts. */
    stores: { databaseUrl: platform.url, valkey: container },
    /** What takes part when an account opens or closes. */
    participants,
    /** For the shop, one of each rarity in `RARITIES`. */
    items,
    /** A player who may enter tournaments. */
    createPlayer: async (): Promise<string> => {
      const accountId = await createPlayer();
      await addPastSessions(accountId);
      return accountId;
    },
    /** Forgets every player and everything that they did, so that a case cannot disturb the next ones. */
    reset: async (): Promise<void> => {
      const { rows } = await sql<{ name: string }>`
        select table_name as name from information_schema.tables
        where table_schema = 'platform' and table_name <> all(${DEFINITIONS})`.execute(database);
      const tables = rows.map(({ name }) => sql.table(`platform.${name}`));
      await run(async (tx) => {
        // Triggers protect the audit and the ledger from the platform, which never does this.
        await sql`set local session_replication_role = replica`.execute(tx);
        await sql`truncate ${sql.join(tables)}`.execute(tx);
      });
    },
    /** Moves the clock, and closes the seasons before for good. */
    startAt: async (instant: Date): Promise<void> => {
      clock.moveTo(instant);
      // After a reset, the time goes back. The sweeper has to know that before it measures how long it has not looked.
      await platform.sweep();
      await closeAllSeasons();
    },
    passTime: async (milliseconds: number): Promise<void> => {
      clock.moveBy(milliseconds);
      await ensureSeasons(database, clock());
      await platform.sweep();
      // After an interruption, the sweeper gives the Game Server time before it refunds.
      for (let look = 0; look < 4; look += 1) {
        clock.moveBy(30 * SECOND);
        await platform.sweep();
      }
    },
    /** Delivers every event, and everything that follows from it. */
    processEvents,
    closeSeasons,
    closeAllSeasons,
    /** Opens a tournament of so many hours that begins now. */
    openTournament: (entryBeads: 50 | 100 | 200, hours: number): Promise<string> => {
      const start = clock().getTime() + 1;
      return publish(
        tournamentKind,
        describeTournament(clock(), {
          entryBeads,
          startsAt: new Date(start).toISOString(),
          endsAt: new Date(start + hours * HOUR).toISOString(),
        }),
      ).finally(() => clock.moveBy(1));
    },
    readTournament: async (id: string) => {
      const { body } = await request("GET", `/v1/tournaments/${id}`);
      return tournamentSchema.parse(body);
    },
    cancelTournament: (tournamentId: string) =>
      run((tx) =>
        modules.tournaments.cancelTournament(tx, {
          tournamentId,
          reason: "Generated by a test",
          actor: ADMINISTRATOR,
        }),
      ),
    adjust: (accountId: string, currency: Currency, amount: number, key: string) =>
      run((tx) =>
        wallet.adjustBalance(tx, {
          accountId,
          currency,
          amount,
          key: `admin:${key}`,
          reason: "Generated by a test",
          actor: ADMINISTRATOR,
        }),
      ),
    grantEmailBonus: (accountId: string) => run((tx) => wallet.grantEmailBonus(tx, accountId)),
    /** Deletes an account as its player does. Returns whether that was possible. */
    closeAccount: (accountId: string): Promise<boolean> =>
      run(async (tx) => {
        if ((await accounts.lockAccount(tx, accountId)) === "closed") return false;
        for (const participant of participants) {
          if ((await participant.mayClose?.(tx, accountId)) !== undefined) return false;
        }
        for (const participant of participants) await participant.closeAccount(tx, accountId);
        await tx.deleteFrom("platform.account_block").where("account_id", "=", accountId).execute();
        await eraseAccount(tx, accountId, clock());
        const event = { name: "account.closed", version: 1, occurredAt: clock(), payload: {} };
        await outbox.publish(tx, { ...event, accountId });
        return true;
      }),
    /** The ranking that grew step by step, and one that was built from nothing now. */
    readRankings: async (seasonId: string) => {
      await modules.leaderboards.keepOnce();
      const rebuilt = modules.createRankings();
      await rebuilt.keepOnce();
      const read = async (routes: typeof rebuilt.routes): Promise<unknown> => {
        const answer = await routes.request(`/leaderboards/season?season=${seasonId}`);
        if (!answer.ok) throw new Error(`The ranking answered ${answer.status}`);
        return answer.json();
      };
      return {
        grown: await read(modules.leaderboards.routes),
        rebuilt: await read(rebuilt.routes),
      };
    },
    [Symbol.asyncDispose]: () => owned.disposeAsync(),
  };
}

export type Arcade = Awaited<ReturnType<typeof startArcade>>;

import { randomBytes, randomUUID, randomUUIDv7 } from "node:crypto";

import { publishDefinition } from "@knit-arcade/api/administration";
import { createGameCatalog } from "@knit-arcade/api/game-catalog";
import { settledSessions } from "@knit-arcade/api/game-sessions";
import { createOutbox } from "@knit-arcade/api/outbox";
import {
  createPlayerProfile,
  createProfileParticipant,
  type PlayerProfileOptions,
  rebuildStatistics,
} from "@knit-arcade/api/player-profile";
import { DEFAULT_ITEMS, itemsById, ownedItems, ownsItem, presentItem } from "@knit-arcade/api/shop";
import {
  type Appearance,
  appearanceSchema,
  domainEventPayloads,
  errorEnvelopeSchema,
  type GameDocument,
  type GameSessionSettled,
  ownProfileSchema,
  publicProfileSchema,
  type TournamentFinalized,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import { describeGame, GAME_ORIGIN } from "./game-catalog-support.ts";
import { describeCharge } from "./game-sessions/charge.ts";
import { describeSettlement } from "./game-sessions/test-database.ts";
import { MEDIA_URL, startShop, WEB_ORIGIN } from "./shop-support.ts";
import type { Neighbours, Routes } from "./wallet/fixture.ts";

type SessionResult = Partial<Pick<GameSessionSettled, "gameId" | "score" | "performance">>;

type Achievements = Awaited<ReturnType<PlayerProfileOptions["highestTiers"]>>;

/** What the modules of other features would say, as each test sets it. */
function createNeighbours() {
  const levels = new Map<string, number>();
  const achievements = new Map<string, Achievements>();
  /** Functions of other modules that fail for now. */
  const broken = new Set<string>();
  const ask = async <Answer>(name: string, answer: Answer): Promise<Answer> => {
    if (broken.has(name)) throw new Error(`${name} is broken`);
    return Promise.resolve(answer);
  };
  return {
    broken,
    setLevel: (accountId: string, seasonId: string, level: number) =>
      void levels.set(`${accountId} ${seasonId}`, level),
    setAchievements: (accountId: string, unlocked: Achievements) =>
      void achievements.set(accountId, unlocked),
    ask,
    levelOf: (_tx: Transaction, accountId: string, seasonId: string) =>
      ask("levelOf", levels.get(`${accountId} ${seasonId}`) ?? 1),
    highestTiers: (_tx: Transaction, accountId: string) =>
      ask("highestTiers", achievements.get(accountId) ?? []),
    runningSeason: (_tx: Transaction, instant: Date) => {
      const id = instant.toISOString().slice(0, 7);
      return ask("runningSeason", { id, name: id === "2027-01" ? { en: "Frosty Wool" } : null });
    },
  };
}

/** What the profile and the catalog offer to another module. */
type ProfileFunctions = Pick<ReturnType<typeof createPlayerProfile>, "publicPlayers"> &
  Pick<ReturnType<typeof createGameCatalog>, "gameTitles">;

interface ProfileSettings {
  /** The routes of a module that shows players. */
  readonly addRoutes?: (neighbours: Neighbours & ProfileFunctions) => Routes;
}

/** The profile beside the real accounts, shop, catalog and outbox, with a clock that only the test moves. */
export async function startProfiles({ addRoutes }: ProfileSettings = {}) {
  const others = createNeighbours();
  const byId: PlayerProfileOptions["items"]["byId"] = async (tx, ids) => {
    await others.ask("itemsById", null);
    return itemsById(tx, ids);
  };
  const createModules = ({ database, clock, logger, accounts }: Neighbours) => {
    const catalog = createGameCatalog({
      database,
      logger,
      clock,
      origins: { trusted: [GAME_ORIGIN], platform: WEB_ORIGIN },
      mediaUrl: MEDIA_URL,
    });
    const profile = createPlayerProfile({
      database,
      clock,
      logger,
      accounts,
      items: {
        defaults: DEFAULT_ITEMS,
        byId,
        owned: ownedItems,
        owns: ownsItem,
        present: (item, locale) =>
          presentItem(item, { mediaUrl: MEDIA_URL, webOrigin: WEB_ORIGIN }, locale),
      },
      gameTitles: async (tx, ids) => {
        await others.ask("gameTitles", null);
        return catalog.gameTitles(tx, ids);
      },
      ...others,
    });
    return { catalog, profile };
  };
  const platform = await startShop({
    addRoutes: (neighbours) => {
      const modules = createModules(neighbours);
      const { routes, publicPlayers } = modules.profile;
      const { gameTitles } = modules.catalog;
      if (addRoutes !== undefined) {
        routes.route("/", addRoutes({ ...neighbours, publicPlayers, gameTitles }));
      }
      return routes;
    },
  });
  const { database, clock, logger, run, request } = platform;
  const { catalog, profile } = createModules(platform);
  const participant = createProfileParticipant({ items: { defaults: DEFAULT_ITEMS, byId } });
  const outbox = createOutbox({ database, logger, now: clock, payloads: domainEventPayloads });
  for (const consumer of profile.consumers) outbox.subscribe(consumer);
  outbox.start();

  const publishGame = async (kind: string, id: string, version: number, document: object) => {
    const found = catalog.kinds.find((each) => each.kind === kind);
    if (found === undefined) throw new Error(`There is no kind ${kind}`);
    const result = await publishDefinition(
      { database, clock },
      { kind: found, id, version, document: JSON.parse(JSON.stringify(document)), actor: null },
    );
    if (result.status !== "accepted") throw new Error(JSON.stringify(result));
  };
  const category = { categoryId: "arcade", name: { en: "Arcade" }, position: 10 };
  await publishGame("game-category", randomUUID(), 1, category);

  const createProfile = (accountId: string): Promise<void> =>
    run(async (tx) => participant.accountCreated?.(tx, { accountId, registeredAt: clock() }));

  /** What the settlement of a session reports. */
  const describeResult = (result: SessionResult): GameSessionSettled => ({
    ...describeSettlement(clock(), clock()),
    ...result,
  });
  const report = (tx: Transaction, accountId: string, session: GameSessionSettled) =>
    outbox.publish(tx, {
      name: "game_session.settled",
      version: 1,
      occurredAt: new Date(session.chargedAt),
      accountId,
      payload: session,
    });

  return {
    ...platform,
    ...others,
    participant,
    outbox,
    publicPlayers: profile.publicPlayers,
    createPlayer: async (): Promise<string> => {
      const accountId = await platform.createPlayer();
      await createProfile(accountId);
      return accountId;
    },
    nicknameOf: async (accountId: string): Promise<string> => {
      const { nickname } = await database
        .selectFrom("platform.account")
        .select("nickname")
        .where("id", "=", accountId)
        .executeTakeFirstOrThrow();
      return nickname ?? "";
    },
    addGame: async (gameId: string, change?: Partial<GameDocument>) => {
      const id = randomUUID();
      await publishGame("game", id, 1, describeGame(gameId, change));
      return {
        change: (next: Partial<GameDocument>) =>
          publishGame("game", id, 2, describeGame(gameId, { ...change, ...next })),
      };
    },
    describeResult,
    /** Reports the settlement again, as an event of its own. */
    reportAgain: async (accountId: string, session: GameSessionSettled): Promise<void> => {
      await run((tx) => report(tx, accountId, session));
      outbox.wake();
    },
    /** Stores the results without telling anybody. */
    storeSessions: async (
      sessions: readonly (GameSessionSettled & { readonly accountId: string })[],
    ): Promise<void> => {
      await database
        .insertInto("platform.game_session")
        .values(sessions.map((session) => describeSettledRow(session.accountId, session)))
        .execute();
    },
    /** Settles a session as its module does: the result and its event in one transaction. */
    settle: async (accountId: string, result: SessionResult = {}): Promise<GameSessionSettled> => {
      const session = describeResult(result);
      await run(async (tx) => {
        await tx
          .insertInto("platform.game_session")
          .values(describeSettledRow(accountId, session))
          .execute();
        await report(tx, accountId, session);
      });
      outbox.wake();
      return session;
    },
    finalize: async (
      ranked: readonly string[],
      change: Partial<TournamentFinalized> = {},
    ): Promise<TournamentFinalized> => {
      const tournament: TournamentFinalized = {
        tournamentId: randomUUIDv7(),
        name: { en: "Winter Weekend" },
        games: ["meteor-rush"],
        endedAt: clock().toISOString(),
        participants: ranked.length,
        ranked: ranked.map((accountId, index) => ({
          accountId,
          place: index + 1,
          score: 1000 - index,
        })),
        entries: ranked.map((accountId) => ({ accountId, entryId: randomUUIDv7(), amount: 50 })),
        ...change,
      };
      await run((tx) =>
        outbox.publish(tx, {
          name: "tournament.finalized",
          version: 1,
          occurredAt: new Date(Date.parse(tournament.endedAt) - 1),
          accountId: null,
          payload: tournament,
        }),
      );
      outbox.wake();
      return tournament;
    },
    /** Resolves when every event so far has had its effect. */
    untilDelivered: async (): Promise<void> => {
      for (;;) {
        const { rows } = await sql`
          select from platform.outbox_delivery where consumed_at is null limit 1`.execute(database);
        if (rows.length === 0) return;
        // A failed delivery would wait for the clock of the test for ever.
        if (platform.logs().includes("a delivery failed")) throw new Error(platform.logs());
        outbox.wake();
        await new Promise((resolve) => {
          setTimeout(resolve, 20);
        });
      }
    },
    rebuild: (accountId?: string, read = settledSessions) =>
      rebuildStatistics({ database, logger, settledSessions: read }, accountId),
    /** Deletes the account as far as the profile is concerned. */
    close: (accountId: string): Promise<void> =>
      run(async (tx) => {
        await participant.closeAccount(tx, accountId);
        await tx
          .updateTable("platform.account")
          .set({
            email: null,
            email_key: null,
            nickname: null,
            nickname_key: null,
            password_hash: null,
            registered_at: null,
            closed_at: clock(),
          })
          .where("id", "=", accountId)
          .execute();
      }),
    ask: (nickname: string, { player, query = "" }: { player?: string; query?: string } = {}) =>
      request("GET", `/v1/players/${encodeURIComponent(nickname)}${query}`, {
        ...(player !== undefined && { player }),
      }),
    readProfile: async (nickname: string, query = "") => {
      const { body } = await request("GET", `/v1/players/${nickname}${query}`);
      return publicProfileSchema.parse(body);
    },
    readOwn: async (player: string) => {
      const { body } = await request("GET", "/v1/profile", { player });
      return ownProfileSchema.strict().parse(body);
    },
    wear: async (player: string, appearance: Partial<Appearance>) => {
      const { status, body } = await request("PUT", "/v1/profile/appearance", {
        player,
        body: appearance,
      });
      if (status === 200) return { status, appearance: appearanceSchema.strict().parse(body) };
      const { code, details } = errorEnvelopeSchema.parse(body).error;
      return { status, code, ...(details !== undefined && { details }) };
    },
    countRows: async (accountId: string): Promise<Record<string, number>> => {
      const { rows } = await sql<Record<string, number>>`select
        (select count(*)::int from platform.player_profile where account_id = ${accountId}) as profiles,
        (select count(*)::int from platform.player_game_statistics where account_id = ${accountId}) as statistics,
        (select count(*)::int from platform.player_counted_session where account_id = ${accountId}) as sessions,
        (select count(*)::int from platform.player_tournament_result where account_id = ${accountId}) as tournaments
      `.execute(database);
      return rows[0] ?? {};
    },
    [Symbol.asyncDispose]: async () => {
      await outbox.stop();
      await platform[Symbol.asyncDispose]();
    },
  };
}

export type TestProfiles = Awaited<ReturnType<typeof startProfiles>>;

/** A session with its result, as the table demands it. */
function describeSettledRow(accountId: string, session: GameSessionSettled) {
  const at = new Date(session.chargedAt);
  return {
    ...describeCharge(accountId, at),
    id: session.gameSessionId,
    game_id: session.gameId,
    state: "settled",
    started_at: at,
    instance_id: randomUUID(),
    module_version: "1.0.0",
    lease_until: at,
    ended_at: new Date(session.settledAt),
    result_id: randomUUID(),
    result_digest: randomBytes(32),
    outcome: session.outcome,
    score: session.score,
    performance: session.performance,
    continues_applied: session.continuesApplied,
    duration_ms: session.durationMs,
    metrics: "{}",
    spend: session.spend,
    payout: session.payout,
    effects: "{}",
  };
}

/** The data of a part that has to be there. */
export function dataOf<Data>(
  part: { status: "available"; data: Data } | { status: "unavailable" },
): Data {
  if (part.status === "unavailable") throw new Error("The part is unavailable");
  return part.data;
}

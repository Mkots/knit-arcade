import { randomUUID } from "node:crypto";

import {
  type AchievementsOptions,
  createAchievementKind,
  createAchievements,
} from "@knit-arcade/api/achievements";
import { applyShippedDefinitions, publishDefinition } from "@knit-arcade/api/administration";
import { hasPendingEvents } from "@knit-arcade/api/outbox";
import {
  type Achievement,
  type AchievementDocument,
  achievementListSchema,
  type GameSessionSettled,
  type TournamentFinalized,
} from "@knit-arcade/contracts";
import { sql } from "kysely";
import { expect } from "vitest";

import { createCatalog, GAME_ID } from "./game-sessions/catalog.ts";
import { describeSettledRow } from "./game-sessions/charge.ts";
import { describeSettlement } from "./game-sessions/test-database.ts";
import { createModules, startProgression } from "./progression-setup.ts";
import type { Neighbours } from "./wallet/fixture.ts";

const LONG_AFTER = new Date("2100-01-01T00:00:00.000Z");

interface Played {
  readonly gameId?: string;
  readonly performance?: number;
  /** Without it, the session is charged and settled at the moment. */
  readonly chargedAt?: string;
}

/** What is lost before the end of a delivery: nothing, the XP of a tier, or everything at the very end. */
type Loss = "nothing" | "xp" | "end";

/** A definition for the number of sessions, with the changes that a test needs. */
export function describeAchievement(
  change: Partial<AchievementDocument> = {},
): AchievementDocument {
  return {
    title: { en: "Night Owl" },
    description: { en: "Finish paid games." },
    picture: null,
    sortOrder: 10,
    metric: "settled_sessions",
    gameId: null,
    minimumPerformance: null,
    period: { kind: "permanent" },
    thresholds: { bronze: 1, silver: 2, gold: 3 },
    ...change,
  };
}

/** The achievements with the real progression, rewards and catalog behind them, and events through the real outbox. */
export async function startAchievements() {
  let loss: Loss = "nothing";
  const createAll = (neighbours: Neighbours) => {
    const { database, clock, logger, accounts } = neighbours;
    const { progression, grantBundle } = createModules(neighbours);
    const games = createCatalog(database, clock);
    const awardXp: AchievementsOptions["awardXp"] = async (tx, cause) => {
      if (loss === "xp") throw new Error("The XP fails after its stitches were granted");
      return progression.awardXp(tx, cause);
    };
    const achievements = createAchievements({
      database,
      clock,
      logger,
      mediaUrl: "https://assets.example/media",
      lockAccount: (tx, accountId) => accounts.lockAccount(tx, accountId),
      publishedGames: (tx) => games.catalog.publishedGames(tx),
      grantBundle,
      awardXp,
    });
    return { games, achievements };
  };
  const platform = await startProgression({
    addRoutes: (neighbours) => createAll(neighbours).achievements.routes,
  });
  const { database, clock, logger, run, outbox, request } = platform;
  const { games, achievements } = createAll(platform);
  await games.prepare();
  for (const consumer of achievements.consumers) {
    outbox.subscribe({
      ...consumer,
      handle: async (tx, event, accountId) => {
        const afterCommit = await consumer.handle(tx, event, accountId);
        if (loss === "end") throw new Error("The process stops before the end");
        return afterCommit;
      },
    });
  }
  outbox.start();
  const createKind = () => createAchievementKind({ clock, logger, games: games.catalog });
  const kind = createKind();

  const publishVersion = async (
    id: string,
    version: number,
    document: AchievementDocument | null,
  ): Promise<string[]> => {
    const result = await publishDefinition(
      { database, clock },
      { kind, id, version, document: JSON.parse(JSON.stringify(document)), actor: null },
    );
    if (result.status !== "refused") return [result.status];
    return result.reasons.map(({ field, code }) => `${field} ${code}`);
  };
  const isPending = () => run((tx) => hasPendingEvents(tx, { occurredBefore: LONG_AFTER }));

  return {
    ...platform,
    games,
    lose: (next: Loss): void => {
      loss = next;
    },
    /** Every achievement and everything about it is gone, so that a test begins with its own ones. */
    clear: async (): Promise<void> => {
      await sql`
        truncate platform.achievement_definition, platform.achievement_progress, platform.achievement_mark,
          platform.achievement_tier`.execute(database);
      await sql`delete from platform.definition where kind = 'achievement'`.execute(database);
    },
    /** Sends a version as the CMS does, and returns the reasons of a refusal as field and code. */
    publishVersion,
    /** Publishes an achievement that has to be accepted, and returns its identifier. */
    add: async (change?: Partial<AchievementDocument>): Promise<string> => {
      const id = randomUUID();
      const answer = await publishVersion(id, 1, describeAchievement(change));
      expect(answer).toEqual(["accepted"]);
      return id;
    },
    /** Does with the first set what every start of the platform does. */
    applyFirstSet: () => applyShippedDefinitions({ database, clock, logger }, [createKind()]),
    /** Settles a session as its module does: the result and its event in one transaction. */
    settle: async (
      accountId: string,
      { chargedAt, gameId = GAME_ID, performance = 100 }: Played = {},
    ): Promise<GameSessionSettled> => {
      const now = clock();
      const charged = chargedAt === undefined ? now : new Date(chargedAt);
      const payload = { ...describeSettlement(charged, now), gameId, performance };
      await run(async (tx) => {
        const row = describeSettledRow(accountId, payload);
        await tx.insertInto("platform.game_session").values(row).execute();
        const event = { name: "game_session.settled", version: 1, occurredAt: charged };
        await outbox.publish(tx, { ...event, accountId, payload });
      });
      outbox.wake();
      return payload;
    },
    /** Finalizes a tournament with places in the order of the players. */
    finalize: async (ranked: readonly string[], endedAt = clock()): Promise<void> => {
      const payload: TournamentFinalized = {
        tournamentId: randomUUID(),
        name: { en: "Winter Cup" },
        games: [GAME_ID],
        endedAt: endedAt.toISOString(),
        participants: ranked.length,
        ranked: ranked.map((accountId, index) => ({
          accountId,
          place: index + 1,
          score: 900 - index,
        })),
        entries: ranked.map((accountId) => ({ accountId, entryId: randomUUID(), amount: 100 })),
      };
      const occurredAt = new Date(endedAt.getTime() - 1);
      const event = { name: "tournament.finalized", version: 1, occurredAt, accountId: null };
      await run((tx) => outbox.publish(tx, { ...event, payload }));
      outbox.wake();
    },
    isPending,
    /** Resolves when every event so far had its effect, also those that followed from others. */
    untilDelivered: () => expect.poll(isPending, { timeout: 20_000 }).toBe(false),
    /** Such as `Night Owl permanent bronze`, by the instant of the unlock. */
    readTiers: async (accountId: string): Promise<string[]> => {
      const rows = await database
        .selectFrom("platform.achievement_tier as unlocked")
        .innerJoin(
          "platform.achievement_definition as definition",
          "definition.id",
          "unlocked.achievement_id",
        )
        .select([
          sql<string>`definition.title ->> 'en'`.as("title"),
          "unlocked.period_key",
          "unlocked.tier",
        ])
        .where("account_id", "=", accountId)
        .orderBy("unlocked.unlocked_at")
        .orderBy("title")
        .orderBy("unlocked.period_key")
        // Bronze, silver and gold.
        .orderBy(sql`array_position(array['bronze', 'silver', 'gold'], unlocked.tier)`)
        .execute();
      return rows.map(({ title, period_key: period, tier }) => `${title} ${period} ${tier}`);
    },
    /** The values by title and period. */
    readValues: async (accountId: string): Promise<Record<string, number>> => {
      const rows = await database
        .selectFrom("platform.achievement_progress as progress")
        .innerJoin(
          "platform.achievement_definition as definition",
          "definition.id",
          "achievement_id",
        )
        .select([
          sql<string>`definition.title ->> 'en'`.as("title"),
          "progress.period_key",
          "progress.value",
        ])
        .where("account_id", "=", accountId)
        .execute();
      return Object.fromEntries(
        rows.map(({ title, period_key: period, value }) => [`${title} ${period}`, value]),
      );
    },
    /** The stitches, boosters and XP that the player has. */
    readRewards: async (accountId: string) => {
      const { balances, boosters, seasons } = await platform.readPlayer(accountId);
      const xp = Object.values(seasons).reduce((sum, season) => sum + season.xp, 0);
      return { stitches: balances.stitches, boosters, xp };
    },
    /** The list as a browser gets it, of a player or of a guest. */
    readList: async (player?: string, query = ""): Promise<Achievement[]> => {
      const settings = player === undefined ? {} : { player };
      const { status, body } = await request("GET", `/v1/achievements${query}`, settings);
      expect(status).toBe(200);
      return achievementListSchema.strict().parse(body).achievements;
    },
  };
}

export type TestAchievements = Awaited<ReturnType<typeof startAchievements>>;

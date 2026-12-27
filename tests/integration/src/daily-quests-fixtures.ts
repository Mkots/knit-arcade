import { randomUUID } from "node:crypto";

import { applyShippedDefinitions, publishDefinition } from "@knit-arcade/api/administration";
import {
  createDailyQuests,
  createQuestTemplateKind,
  questsParticipant,
  removeOldDays,
} from "@knit-arcade/api/daily-quests";
import { createGameCatalog } from "@knit-arcade/api/game-catalog";
import { createLevelTrackKind, levelTracks } from "@knit-arcade/api/progression";
import { createSeasonKind, ensureSeasons } from "@knit-arcade/api/seasons";
import { createItemKind } from "@knit-arcade/api/shop";
import {
  errorEnvelopeSchema,
  type GameDocument,
  type GameSessionSettled,
  type Quest,
  type QuestDifficulty,
  type QuestKind,
  questReplacementSchema,
  questsSchema,
} from "@knit-arcade/contracts";
import { sql } from "kysely";
import { z } from "zod";

import { eraseAccount } from "./accounts.ts";
import { createRewards, MEDIA_URL } from "./daily-rewards/setup.ts";
import { describeGame, GAME_ORIGIN } from "./game-catalog-support.ts";
import { describeCharge, describeSettledRow } from "./game-sessions/charge.ts";
import { describeSettlement } from "./game-sessions/test-database.ts";
import { createModules } from "./progression-setup.ts";
import { WEB_ORIGIN } from "./shop-support.ts";
import { type Neighbours, startWallet } from "./wallet/fixture.ts";

const NOON = "2027-01-14T12:00:00.000Z";
/** What a new player gets, as `kind target`. */
export const FIXED = ["play_sessions 2", "total_performance 1000", "reach_performance 500"];

export interface Play {
  readonly gameId?: string;
  readonly performance?: number;
  readonly outcome?: GameSessionSettled["outcome"];
  readonly stake?: GameSessionSettled["stake"];
  /** By default now. */
  readonly chargedAt?: string;
}

interface Answer {
  readonly status: number;
  readonly isRepetition: boolean;
  readonly replacedQuestId?: string;
  readonly quest?: Quest;
  readonly code?: string;
}

/** Such as `reach_performance 500`. */
export const summarize = ({ kind, target }: Pick<Quest, "kind" | "target">): string =>
  `${kind} ${target}`;

/** Quests with the real accounts, wallet, rewards, levels, catalog and outbox, and a clock that only the test moves. */
export async function startQuests(games: readonly string[] = ["meteor-rush"]) {
  /** Lets the XP fail after everything before them was stored. */
  let isXpFailing = false;
  const createParts = (neighbours: Neighbours) => {
    const { database, clock, logger, accounts } = neighbours;
    const catalog = createGameCatalog({
      database,
      logger,
      clock,
      origins: { trusted: [GAME_ORIGIN], platform: WEB_ORIGIN },
      mediaUrl: MEDIA_URL,
    });
    const { progression } = createModules(neighbours);
    const quests = createDailyQuests({
      database,
      clock,
      logger,
      publishedGames: (tx) => catalog.publishedGames(tx),
      gameTitles: catalog.gameTitles,
      grantBundle: createRewards(neighbours).grantBundle,
      awardXp: async (tx, cause) => {
        const awarded = await progression.awardXp(tx, cause);
        if (isXpFailing) throw new Error("The XP fail after everything was stored");
        return awarded;
      },
      requireActiveAccount: (tx, accountId) => accounts.requireActiveAccount(tx, accountId),
      lockAccount: (tx, accountId) => accounts.lockAccount(tx, accountId),
    });
    return { catalog, quests };
  };
  const platform = await startWallet({
    addRoutes: (neighbours) => createParts(neighbours).quests.routes,
  });
  const { database, clock, logger, outbox, run, request } = platform;
  const { catalog, quests } = createParts(platform);
  const templateKind = createQuestTemplateKind({ clock });
  await applyShippedDefinitions({ database, clock, logger }, [
    createItemKind({ clock, logger }),
    createLevelTrackKind({ clock }),
    createSeasonKind({ clock, levelTracks }),
    templateKind,
  ]);
  const moveTo = async (instant: string): Promise<void> => {
    clock.moveTo(new Date(instant));
    await ensureSeasons(database, clock());
  };
  await moveTo(NOON);
  for (const consumer of quests.consumers) outbox.subscribe(consumer);
  outbox.start();

  const publish = async (kind: string, id: string, version: number, document: unknown) => {
    const found = [templateKind, ...catalog.kinds].find((each) => each.kind === kind);
    if (found === undefined) throw new Error(`There is no kind ${kind}`);
    const result = await publishDefinition(
      { database, clock },
      { kind: found, id, version, document: z.json().parse(document), actor: null },
    );
    if (result.status !== "refused") return [result.status];
    return result.reasons.map(({ field, code }) => `${field} ${code}`);
  };
  const accept = async (...order: Parameters<typeof publish>): Promise<void> => {
    const [answer, ...others] = await publish(...order);
    if (answer !== "accepted") throw new Error([answer, ...others].join(", "));
  };
  const category = { categoryId: "arcade", name: { en: "Arcade" }, position: 10 };
  await accept("game-category", randomUUID(), 1, category);
  const published = new Map<string, { readonly id: string; version: number }>();
  /** Publishes a game, or changes it. */
  const setGame = async (gameId: string, change: Partial<GameDocument> = {}): Promise<void> => {
    const game = published.get(gameId) ?? { id: randomUUID(), version: 0 };
    published.set(gameId, game);
    game.version += 1;
    const document = describeGame(gameId, { title: { en: `Game ${gameId}` }, ...change });
    await accept("game", game.id, game.version, document);
  };
  for (const gameId of games) await setGame(gameId);

  const describePlay = (play: Play): GameSessionSettled => {
    const chargedAt = play.chargedAt === undefined ? clock() : new Date(play.chargedAt);
    const { gameId = games[0] ?? "meteor-rush", performance = 100, outcome = "defeated" } = play;
    const settled = describeSettlement(chargedAt, clock());
    return { ...settled, gameId, performance, outcome, stake: play.stake ?? 50 };
  };
  const report = async (accountId: string, session: GameSessionSettled): Promise<void> => {
    await run((tx) =>
      outbox.publish(tx, {
        name: "game_session.settled",
        version: 1,
        occurredAt: new Date(session.chargedAt),
        accountId,
        payload: session,
      }),
    );
    outbox.wake();
  };
  /** Resolves when every event so far has had its effect. */
  const untilDelivered = async (): Promise<void> => {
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
  };
  /** Stores the result of a session. Nobody hears of it yet. */
  const store = async (
    accountId: string,
    plays: readonly Play[],
  ): Promise<GameSessionSettled[]> => {
    const sessions = plays.map((play) => describePlay(play));
    const rows = sessions.map((session) => ({
      ...describeSettledRow(accountId, session),
      stake: session.stake,
    }));
    await database.insertInto("platform.game_session").values(rows).execute();
    return sessions;
  };
  const read = async (player: string, query = "") => {
    const { status, body } = await request("GET", `/v1/quests${query}`, { player });
    if (status !== 200) throw new Error(JSON.stringify(body));
    return questsSchema.strict().parse(body);
  };

  return {
    ...platform,
    moveTo,
    publish,
    setGame,
    failXp: (state: boolean): void => {
      isXpFailing = state;
    },
    untilDelivered,
    store,
    report,
    /** Settles paid sessions one after the other, and waits until the quests know them. */
    play: async (accountId: string, ...plays: readonly Play[]): Promise<GameSessionSettled[]> => {
      const sessions = await store(accountId, plays);
      for (const session of sessions) await report(accountId, session);
      await untilDelivered();
      return sessions;
    },
    /** Stores a paid session that has not ended. */
    openPaidSession: async (accountId: string): Promise<string> => {
      const charge = describeCharge(accountId, clock());
      await database.insertInto("platform.game_session").values(charge).execute();
      return charge.id;
    },
    /** A player who played like this on each of the last days: 4 sessions a day with a performance of 520. */
    createRegular: async (gameIds: readonly string[] = games): Promise<string> => {
      const accountId = await platform.createPlayer();
      const today = clock().getTime();
      const plays = Array.from({ length: 24 }, (_, index) => ({
        gameId: gameIds[index % gameIds.length] ?? "",
        performance: 520,
        chargedAt: new Date(
          today - (Math.floor(index / 4) + 1) * 24 * 60 * 60 * 1000 + (index % 4) * 60_000,
        ).toISOString(),
      }));
      await store(accountId, plays);
      return accountId;
    },
    read,
    /** The quests of today as `kind target`, easy first. */
    readShort: async (player: string) => (await read(player)).quests.map(summarize),
    /** The quest of a difficulty. */
    readOne: async (player: string, difficulty: QuestDifficulty): Promise<Quest> => {
      const found = (await read(player)).quests.find((quest) => quest.difficulty === difficulty);
      if (found === undefined) throw new Error(`There is no ${difficulty} quest`);
      return found;
    },
    replace: async (
      player: string,
      questId: string,
      key: string = randomUUID(),
    ): Promise<Answer> => {
      const path = `/v1/quests/${questId}/replace`;
      const { status, headers, body } = await request("POST", path, { player, key });
      const isRepetition = headers.get("idempotent-replay") === "true";
      if (status < 300) {
        return { status, isRepetition, ...questReplacementSchema.strict().parse(body) };
      }
      return { status, isRepetition, code: errorEnvelopeSchema.parse(body).error.code };
    },
    /** What the quests of a player were paid with. */
    readPaid: async (accountId: string) => {
      const bundles = await database
        .selectFrom("platform.reward_grant")
        .select(["source_key", "beads", "stitches", "items", "occurred_at"])
        .where("account_id", "=", accountId)
        .where("source", "=", "quest")
        .orderBy("stitches")
        .execute();
      const awards = await database
        .selectFrom("platform.xp_award")
        .select(["source_id", "season_id", "base_xp"])
        .where("account_id", "=", accountId)
        .where("source", "=", "quest")
        .execute();
      return bundles.map((bundle) => {
        const award = awards.filter(({ source_id: id }) => id === bundle.source_key);
        return {
          questId: bundle.source_key,
          beads: bundle.beads,
          stitches: bundle.stitches,
          items: bundle.items,
          occurredAt: bundle.occurred_at.toISOString(),
          xp: award.map(({ base_xp: xp }) => xp),
          seasons: award.map(({ season_id: id }) => id),
        };
      });
    },
    /** Every quest that is stored for a player. */
    readStored: async (accountId: string) => {
      const { rows } = await sql<{ day: string; difficulty: string; state: string; kind: string }>`
        select to_char(day, 'YYYY-MM-DD') as day, difficulty, state, kind from platform.quest
        where account_id = ${accountId} order by day, array_position(array['easy', 'medium', 'hard'], difficulty), id`.execute(
        database,
      );
      return rows;
    },
    /** Switches a kind on or off, or gives it another text, as the next version of its definition. */
    setTemplate: async (
      kind: QuestKind,
      version: number,
      change: { readonly enabled?: boolean; readonly text?: string },
    ): Promise<string[]> => {
      const { id, text } = await database
        .selectFrom("platform.quest_template")
        .select(["id", "text"])
        .where("kind", "=", kind)
        .executeTakeFirstOrThrow();
      const { enabled = true } = change;
      const document = {
        kind,
        enabled,
        text: change.text === undefined ? text : { en: change.text },
      };
      return publish("quest-template", id, version, document);
    },
    removeOldDays: () => removeOldDays({ database, clock }),
    exportQuests: (accountId: string) =>
      run((tx) => Promise.resolve(questsParticipant.exportAccount?.(tx, accountId))),
    /** Deletes the account as far as the quests are concerned. */
    close: (accountId: string): Promise<void> =>
      run(async (tx) => {
        await questsParticipant.closeAccount(tx, accountId);
        await eraseAccount(tx, accountId, clock());
      }),
  };
}

export type TestQuests = Awaited<ReturnType<typeof startQuests>>;

import {
  type GameRanking,
  gameSessionSettledSchema,
  seasonFinalizedSchema,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import type { SettledSession } from "../game-sessions/index.ts";
import type { EventConsumer } from "../outbox/index.ts";
import { boundsOf, seasonOf } from "../seasons/index.ts";
import type { LeaderboardsOptions } from "./dependencies.ts";
import { readPlaces } from "./shown-players.ts";

type FinishedSession = Pick<
  SettledSession,
  "gameSessionId" | "accountId" | "gameId" | "chargedAt" | "settledAt" | "score"
>;

type Accounts = Pick<LeaderboardsOptions, "accounts">;

/** Keeps the best score of each player, game and season. */
export function createScoreConsumer(options: Accounts): EventConsumer {
  return {
    name: "leaderboards.game",
    events: ["game_session.settled"],
    async handle(tx, { payload }, accountId) {
      if (accountId === null) throw new Error("A settled session belongs to a player");
      const { chargedAt, settledAt, ...session } = gameSessionSettledSchema.parse(payload);
      const instants = { chargedAt: new Date(chargedAt), settledAt: new Date(settledAt) };
      await storeScores(tx, options, accountId, [{ ...session, ...instants, accountId }]);
    },
  };
}

/** The rankings of games only show the running season, so nobody needs the scores of a final one. */
export const finalConsumer: EventConsumer = {
  name: "leaderboards.final",
  events: ["season.finalized"],
  async handle(tx, { payload }) {
    const { seasonId } = seasonFinalizedSchema.parse(payload);
    await tx.deleteFrom("platform.game_best_score").where("season_id", "<=", seasonId).execute();
    await tx.deleteFrom("platform.game_ranking_fill").where("season_id", "<=", seasonId).execute();
  },
};

/**
 * Stores the sessions of one player that are better than what is there. A repetition is never better, so it changes nothing. Every
 * settled session counts, also one that was abandoned. Demos and refunds never get here.
 */
// [impl:leaderboards/fr-006#1]
export async function storeScores(
  tx: Transaction,
  { accounts }: Accounts,
  accountId: string,
  sessions: readonly FinishedSession[],
): Promise<void> {
  if ((await accounts.lockAccount(tx, accountId)) === "closed") return;
  for (const { gameSessionId, gameId, chargedAt, settledAt, score } of sessions) {
    if (score < 1) continue;
    // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction has one connection
    await tx
      .insertInto("platform.game_best_score")
      .values({
        season_id: seasonOf(chargedAt),
        game_id: gameId,
        account_id: accountId,
        score,
        settled_at: settledAt,
        game_session_id: gameSessionId,
      })
      .onConflict((conflict) =>
        conflict
          .columns(["season_id", "game_id", "account_id"])
          .doUpdateSet((update) => ({
            score: update.ref("excluded.score"),
            settled_at: update.ref("excluded.settled_at"),
            game_session_id: update.ref("excluded.game_session_id"),
          }))
          .where(
            sql<boolean>`(-excluded.score, excluded.settled_at) < (-game_best_score.score, game_best_score.settled_at)`,
          ),
      )
      .execute();
  }
}

interface GameQuestion {
  readonly gameId: string;
  readonly limit: number;
  /** Nobody for a guest. */
  readonly reader: string | undefined;
  readonly locale: string;
}

interface GamePlaces {
  readonly first: readonly { readonly accountId: string; readonly score: number }[];
  readonly own: { readonly place: number; readonly score: number } | undefined;
}

/** The best scores of the running season, or nothing for a game that is not on offer. */
// [impl:leaderboards/fr-005#1]
export async function readGameRanking(
  options: LeaderboardsOptions,
  { gameId, limit, reader, locale }: GameQuestion,
): Promise<GameRanking | undefined> {
  const seasonId = seasonOf(options.clock());
  return options.database
    .transaction()
    .setIsolationLevel("repeatable read")
    .setAccessMode("read only")
    .execute(async (tx) => {
      const games = await options.gameTitles(tx, [gameId]);
      if (games.get(gameId)?.offered !== true) return undefined;
      const { places, players } = await readPlaces<GamePlaces>(tx, options, {
        locale,
        read: async (exclude) => {
          const scores = { seasonId, gameId, exclude };
          return {
            first: await readFirst(tx, scores, limit),
            own: reader === undefined ? undefined : await readOwn(tx, scores, reader),
          };
        },
        accountsOf: ({ first }) => first.map(({ accountId }) => accountId),
      });
      return {
        gameId,
        season: { id: seasonId, endsAt: boundsOf(seasonId).endsAt.toISOString() },
        entries: places.first.flatMap(({ accountId, score }, index) => {
          const player = players.get(accountId);
          return player === undefined
            ? []
            : [{ place: index + 1, player, score, isOwn: accountId === reader }];
        }),
        own: reader === undefined ? null : (places.own ?? { place: null, score: null }),
      };
    });
}

interface Scores {
  readonly seasonId: string;
  readonly gameId: string;
  readonly exclude: readonly string[];
}

const selectScores = (tx: Transaction, { seasonId, gameId, exclude }: Scores) =>
  tx
    .selectFrom("platform.game_best_score")
    .where("season_id", "=", seasonId)
    .where("game_id", "=", gameId)
    .where(sql<boolean>`account_id <> all(${exclude}::uuid[])`);

const readFirst = (tx: Transaction, scores: Scores, limit: number) =>
  selectScores(tx, scores)
    .select(["account_id as accountId", "score"])
    .orderBy("score", "desc")
    .orderBy("settled_at")
    .orderBy("account_id")
    .limit(limit)
    .execute();

async function readOwn(
  tx: Transaction,
  scores: Scores,
  accountId: string,
): Promise<GamePlaces["own"]> {
  const own = await selectScores(tx, scores)
    .select(["score", "settled_at as settledAt"])
    .where("account_id", "=", accountId)
    .executeTakeFirst();
  if (own === undefined) return undefined;
  const { score, settledAt } = own;
  const { count } = await selectScores(tx, scores)
    .select((query) => query.fn.countAll<string>().as("count"))
    .where(
      sql<boolean>`(-score, settled_at, account_id) < (${-score}::integer, ${settledAt}::timestamptz, ${accountId}::uuid)`,
    )
    .executeTakeFirstOrThrow();
  return { place: Number(count) + 1, score };
}

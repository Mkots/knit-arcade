import { seasonOf } from "../seasons/index.ts";
import type { LeaderboardsOptions } from "./dependencies.ts";
import { storeScores } from "./game-scores.ts";

const RETRY_MS = 30_000;

type FillOptions = Pick<
  LeaderboardsOptions,
  "database" | "clock" | "logger" | "accounts" | "settledSessions"
>;

export interface ScoreFill {
  readonly start: () => void;
  readonly stop: () => Promise<void>;
}

/** Takes over the sessions from before the rankings existed, in the background, until it has succeeded once for the running season. */
export function createScoreFill(options: FillOptions): ScoreFill {
  const stopping = new AbortController();
  let filling: Promise<void> = Promise.resolve();
  let timer: NodeJS.Timeout | undefined;
  const start = (): void => {
    filling = fillScores(options, stopping.signal).catch((error: unknown) => {
      if (stopping.signal.aborted) return;
      options.logger.error({ err: error }, "best scores not filled");
      timer = setTimeout(start, RETRY_MS);
    });
  };
  return {
    start,
    stop: async () => {
      stopping.abort();
      clearTimeout(timer);
      await filling;
    },
  };
}

/**
 * Begins again from the first session after every interruption, which changes nothing that is there. A score alone does not show that the
 * others are there as well, so the end is noted by itself.
 */
export async function fillScores(options: FillOptions, stopping?: AbortSignal): Promise<void> {
  const { database, clock, logger, settledSessions } = options;
  const seasonId = seasonOf(clock());
  const done = await database
    .selectFrom("platform.game_ranking_fill")
    .select("season_id")
    .where("season_id", "=", seasonId)
    .executeTakeFirst();
  if (done !== undefined) return;
  const startedAt = performance.now();
  let count = 0;
  let after: Awaited<ReturnType<typeof settledSessions>>[number] | undefined;
  /* oxlint-disable eslint/no-await-in-loop -- one account after the other, so that players hardly notice */
  do {
    const page = await database
      .transaction()
      .execute((tx) => settledSessions(tx, { seasonId, ...(after !== undefined && { after }) }));
    for (const [accountId, sessions] of Map.groupBy(page, (session) => session.accountId)) {
      stopping?.throwIfAborted();
      await database.transaction().execute((tx) => storeScores(tx, options, accountId, sessions));
    }
    count += page.length;
    after = page.at(-1);
  } while (after !== undefined);
  /* oxlint-enable eslint/no-await-in-loop */
  await database
    .insertInto("platform.game_ranking_fill")
    .values({ season_id: seasonId, completed_at: clock() })
    .onConflict((conflict) => conflict.doNothing())
    .execute();
  const durationMs = Math.round(performance.now() - startedAt);
  logger.info({ season: seasonId, sessions: count, durationMs }, "best scores filled");
}

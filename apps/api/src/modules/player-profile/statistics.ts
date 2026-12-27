import { gameSessionSettledSchema, type PublicProfile } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import { sql } from "kysely";
import type { Logger } from "pino";

import { chooseText } from "../../localized-text.ts";
import type { SettledSession, settledSessions } from "../game-sessions/index.ts";
import type { EventConsumer } from "../outbox/index.ts";
import type { PlayerProfileOptions } from "./dependencies.ts";

const ACCOUNTS_PER_PAGE = 500;

type CountedSession = Pick<
  SettledSession,
  "gameSessionId" | "accountId" | "gameId" | "score" | "performance"
>;

/** Counts each settled session of a player, however often and in whatever order it is reported. */
// [impl:player-profile/fr-009#1]
export const statisticsConsumer: EventConsumer = {
  name: "player-profile.statistics",
  events: ["game_session.settled"],
  async handle(tx, { payload }, accountId) {
    if (accountId === null) throw new Error("A settled session belongs to a player");
    const { gameSessionId, gameId, score, performance } = gameSessionSettledSchema.parse(payload);
    // Waits for a rebuild and for a deletion. After a deletion, there is nothing to count.
    const profile = await tx
      .selectFrom("platform.player_profile")
      .select("account_id")
      .where("account_id", "=", accountId)
      .forKeyShare()
      .executeTakeFirst();
    if (profile === undefined) return;
    await countSessions(tx, [{ gameSessionId, accountId, gameId, score, performance }]);
  },
};

/** Adds the sessions that are not part of the statistics yet, in one statement. */
async function countSessions(tx: Transaction, sessions: readonly CountedSession[]): Promise<void> {
  await sql`
    with reported as (
      select * from jsonb_to_recordset(${JSON.stringify(sessions)}::jsonb) as session (
        "gameSessionId" uuid, "accountId" uuid, "gameId" text, score integer, performance integer
      )
    ), counted as (
      insert into platform.player_counted_session (game_session_id, account_id)
      select "gameSessionId", "accountId" from reported
      on conflict do nothing
      returning game_session_id
    )
    insert into platform.player_game_statistics as known
      (account_id, game_id, sessions, best_score, best_performance)
    select "accountId", "gameId", count(*), max(score), max(performance)
    from reported join counted on game_session_id = "gameSessionId"
    group by "accountId", "gameId"
    on conflict (account_id, game_id) do update set
      sessions = known.sessions + excluded.sessions,
      best_score = greatest(known.best_score, excluded.best_score),
      best_performance = greatest(known.best_performance, excluded.best_performance)
  `.execute(tx);
}

interface RebuildOptions {
  readonly database: Database;
  readonly logger: Logger;
  readonly settledSessions: typeof settledSessions;
}

/**
 * Calculates the statistics again from the stored sessions, for one player or for all. Each player has a transaction of their
 * own, so profiles stay readable, and the work can be stopped and repeated.
 */
// [impl:player-profile/fr-010#1]
export async function rebuildStatistics(
  options: RebuildOptions,
  onlyAccountId?: string,
): Promise<{ readonly accounts: number; readonly sessions: number }> {
  const { database, logger } = options;
  const total = { accounts: 0, sessions: 0 };
  let after: string | undefined;
  /* oxlint-disable eslint/no-await-in-loop -- one player after the other, so that a rebuild never uses the whole pool */
  for (;;) {
    const page = await readAccounts(database, { after, onlyAccountId });
    for (const accountId of page) {
      const sessions = await database
        .transaction()
        .execute((tx) => rebuildAccount(tx, options, accountId));
      if (sessions === undefined) continue;
      total.accounts += 1;
      total.sessions += sessions;
    }
    after = page.at(-1);
    if (page.length < ACCOUNTS_PER_PAGE) break;
  }
  /* oxlint-enable eslint/no-await-in-loop */
  logger.info(total, "statistics rebuilt");
  return total;
}

async function readAccounts(
  database: Database,
  { after, onlyAccountId }: Readonly<Record<"after" | "onlyAccountId", string | undefined>>,
): Promise<string[]> {
  const rows = await database
    .selectFrom("platform.player_profile")
    .select("account_id")
    .$if(after !== undefined, (query) => query.where("account_id", ">", after ?? ""))
    .$if(onlyAccountId !== undefined, (query) =>
      query.where("account_id", "=", onlyAccountId ?? ""),
    )
    .orderBy("account_id")
    .limit(ACCOUNTS_PER_PAGE)
    .execute();
  return rows.map(({ account_id: accountId }) => accountId);
}

/** Returns the number of counted sessions, or nothing if the account was deleted meanwhile. */
async function rebuildAccount(
  tx: Transaction,
  { settledSessions: readPage }: RebuildOptions,
  accountId: string,
): Promise<number | undefined> {
  // Waits for reports that are being counted, and holds back the next ones. They find their session counted, or count it.
  const profile = await tx
    .selectFrom("platform.player_profile")
    .select("account_id")
    .where("account_id", "=", accountId)
    .forUpdate()
    .executeTakeFirst();
  if (profile === undefined) return undefined;
  for (const table of [
    "platform.player_counted_session",
    "platform.player_game_statistics",
  ] as const) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one connection runs them one after the other
    await tx.deleteFrom(table).where("account_id", "=", accountId).execute();
  }
  let sessions = 0;
  let last: SettledSession | undefined;
  do {
    /* oxlint-disable eslint/no-await-in-loop -- each page starts after the one before */
    const page = await readPage(tx, { accountId, ...(last !== undefined && { after: last }) });
    if (page.length > 0) await countSessions(tx, page);
    /* oxlint-enable eslint/no-await-in-loop */
    sessions += page.length;
    last = page.at(-1);
  } while (last !== undefined);
  return sessions;
}

/** One line for each game that the player finished, the most played one first. */
// [impl:player-profile/fr-008#1]
export async function readStatistics(
  tx: Database,
  { gameTitles }: Pick<PlayerProfileOptions, "gameTitles">,
  { accountId, locale }: { readonly accountId: string; readonly locale: string },
): Promise<Extract<PublicProfile["games"], { status: "available" }>["data"]> {
  const rows = await selectStatistics(tx, accountId);
  const titles = await gameTitles(
    tx,
    rows.map(({ gameId }) => gameId),
  );
  const byText = new Intl.Collator(locale).compare;
  return rows
    .map(({ gameId, ...numbers }) => {
      const game = titles.get(gameId);
      const offered = game?.offered === true;
      return Object.assign(numbers, {
        title: game === undefined ? gameId : chooseText(game.title, locale),
        offered,
        ...(offered && { gameId }),
      });
    })
    .toSorted((one, other) => other.sessions - one.sessions || byText(one.title, other.title));
}

export const exportStatistics = (tx: Database, accountId: string) =>
  selectStatistics(tx, accountId);

const selectStatistics = (tx: Database, accountId: string) =>
  tx
    .selectFrom("platform.player_game_statistics")
    .select([
      "game_id as gameId",
      "sessions",
      "best_score as bestScore",
      "best_performance as bestPerformance",
    ])
    .where("account_id", "=", accountId)
    .orderBy("game_id")
    .execute();

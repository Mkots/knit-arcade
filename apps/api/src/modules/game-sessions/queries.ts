import { type GameSessionSettled, gameSessionSettledSchema } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

const OPEN_STATES = ["charged", "active", "awaiting_continue"] as const;

/** Whether a player has a paid session that is neither settled nor refunded. */
export async function hasOpenSessions(
  tx: Transaction,
  { accountId }: { readonly accountId: string },
): Promise<boolean> {
  const row = await tx
    .selectFrom("platform.game_session")
    .select("id")
    .where("account_id", "=", accountId)
    .where("state", "in", OPEN_STATES)
    .limit(1)
    .executeTakeFirst();
  return row !== undefined;
}

const SESSIONS_PER_PAGE = 500;

/** A paid session with its result, as its event reports it. */
export interface SettledSession extends GameSessionSettled {
  readonly accountId: string;
}

interface SettledSearch {
  readonly accountId?: string;
  /** The last session of the page before. */
  readonly after?: Pick<SettledSession, "chargedAt" | "gameSessionId">;
}

/** One page of the settled sessions in the order of their charges, also those of deleted accounts. */
export async function settledSessions(
  tx: Transaction,
  { accountId, after }: SettledSearch,
): Promise<SettledSession[]> {
  const rows = await tx
    .selectFrom("platform.game_session")
    .selectAll()
    .where("state", "=", "settled")
    .$if(accountId !== undefined, (query) => query.where("account_id", "=", accountId ?? ""))
    .$if(after !== undefined, (query) =>
      query.where(
        sql<boolean>`(charged_at, id) > (${after?.chargedAt}::timestamptz, ${after?.gameSessionId}::uuid)`,
      ),
    )
    .orderBy("charged_at")
    .orderBy("id")
    .limit(SESSIONS_PER_PAGE)
    .execute();
  return rows.map((row) => {
    // A settled session has all of its result, as the table demands.
    const session = gameSessionSettledSchema.parse({
      gameSessionId: row.id,
      gameId: row.game_id,
      definitionVersion: row.definition_version,
      tournamentId: row.tournament_id,
      chargedAt: row.charged_at.toISOString(),
      settledAt: row.ended_at?.toISOString(),
      stake: row.stake,
      continuesApplied: row.continues_applied,
      spend: row.spend,
      outcome: row.outcome,
      score: row.score,
      performance: row.performance,
      payout: row.payout,
      durationMs: row.duration_ms,
    });
    return Object.assign(session, { accountId: row.account_id });
  });
}

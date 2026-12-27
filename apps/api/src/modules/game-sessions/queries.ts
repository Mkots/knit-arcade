import { sessionOutcomeSchema } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import { type Position, readCursor, writeCursor } from "../../instant-cursor.ts";
import { readStake } from "./events.ts";
import type { SettledSession } from "./participants.ts";
import { OPEN_STATES } from "./sessions.ts";
import { takeStartLock } from "./start-lock.ts";

const SETTLED_PAGE = 500;
const ADMIN_PAGE = 50;

interface OpenSearch {
  /** With it, the question has to be the first lock of its transaction. */
  readonly chargedBefore?: Date;
  readonly tournamentId?: string;
  readonly accountId?: string;
}

/**
 * Whether a paid session that fits is neither settled nor refunded. With `chargedBefore`, it waits for the starts that are being
 * committed. Each later start gets a later instant, so the answer stays true.
 */
export async function hasOpenSessions(
  tx: Transaction,
  { chargedBefore, tournamentId, accountId }: OpenSearch,
): Promise<boolean> {
  if (chargedBefore !== undefined) await takeStartLock(tx);
  let query = tx
    .selectFrom("platform.game_session")
    .select("id")
    .where("state", "in", OPEN_STATES)
    .limit(1);
  if (chargedBefore !== undefined) query = query.where("charged_at", "<", chargedBefore);
  if (tournamentId !== undefined) query = query.where("tournament_id", "=", tournamentId);
  if (accountId !== undefined) query = query.where("account_id", "=", accountId);
  return (await query.executeTakeFirst()) !== undefined;
}

/** The number of settled paid sessions that this account ever had. */
export async function settledSessionCount(tx: Transaction, accountId: string): Promise<number> {
  const { count } = await tx
    .selectFrom("platform.game_session")
    .select((select) => select.fn.countAll<string>().as("count"))
    .where("account_id", "=", accountId)
    .where("state", "=", "settled")
    .executeTakeFirstOrThrow();
  return Number(count);
}

/** The settled session of an account that was charged at this instant, or nothing. */
export async function settledSessionAt(
  tx: Transaction,
  accountId: string,
  chargedAt: Date,
): Promise<string | null> {
  const session = await tx
    .selectFrom("platform.game_session")
    .select("id")
    .where("account_id", "=", accountId)
    .where("charged_at", "=", chargedAt)
    .where("state", "=", "settled")
    .executeTakeFirst();
  return session?.id ?? null;
}

interface SettledSearch {
  readonly accountId?: string;
  /** The month of the charge in UTC, such as `2027-01`. */
  readonly seasonId?: string;
  readonly chargedFrom?: Date;
  readonly chargedBefore?: Date;
  /** The last row of the page before. */
  readonly after?: Pick<SettledSession, "chargedAt" | "gameSessionId">;
}

/** Up to 500 settled sessions in the order of their charges, also of deleted accounts. An empty page is the end. */
export async function settledSessions(
  tx: Transaction,
  { accountId, seasonId, chargedFrom, chargedBefore, after }: SettledSearch,
): Promise<SettledSession[]> {
  let query = tx
    .selectFrom("platform.game_session")
    .selectAll()
    .where("state", "=", "settled")
    .orderBy("charged_at")
    .orderBy("id")
    .limit(SETTLED_PAGE);
  if (accountId !== undefined) query = query.where("account_id", "=", accountId);
  if (seasonId !== undefined) {
    const start = `${seasonId}-01`;
    query = query
      .where("charged_at", ">=", startOf(start))
      .where("charged_at", "<", startOf(start, "1 month"));
  }
  if (chargedFrom !== undefined) query = query.where("charged_at", ">=", chargedFrom);
  if (chargedBefore !== undefined) query = query.where("charged_at", "<", chargedBefore);
  if (after !== undefined) {
    const { chargedAt, gameSessionId } = after;
    query = query.where(sql<boolean>`(charged_at, id) > (${chargedAt}, ${gameSessionId}::uuid)`);
  }
  const rows = await query.execute();
  return rows.map((row) => ({
    gameSessionId: row.id,
    accountId: row.account_id,
    gameId: row.game_id,
    definitionVersion: row.definition_version,
    tournamentId: row.tournament_id,
    chargedAt: row.charged_at,
    settledAt: need(row.ended_at),
    stake: readStake(row.stake),
    continuesApplied: need(row.continues_applied),
    spend: need(row.spend),
    outcome: sessionOutcomeSchema.parse(row.outcome),
    score: need(row.score),
    performance: need(row.performance),
    payout: need(row.payout),
    durationMs: need(row.duration_ms),
  }));
}

/** The constraints of the table demand these values for a settled session. */
function need<Value>(value: Value | null): Value {
  if (value === null) throw new Error("A settled session has no result");
  return value;
}

export interface AdminSearch {
  readonly accountId: string;
  /** Days of the charge in UTC such as `2027-01-31`, both included. */
  readonly from?: string | undefined;
  readonly to?: string | undefined;
  readonly gameId?: string | undefined;
  /** The cursor `next` of the page before. */
  readonly after?: string | undefined;
}

/** Up to 50 sessions of an account, the newest first, whatever happened to the account. */
export async function sessionsForAdmin(
  tx: Transaction,
  { accountId, from, to, gameId, after }: AdminSearch,
) {
  let query = tx
    .selectFrom("platform.game_session as session")
    .selectAll("session")
    .select((select) =>
      select
        .selectFrom("platform.game_session_continue as bought")
        .select((count) => count.fn.countAll<string>().as("count"))
        .whereRef("bought.session_id", "=", "session.id")
        .as("continues_paid"),
    )
    .where("account_id", "=", accountId)
    .orderBy("charged_at", "desc")
    .orderBy("id", "desc")
    .limit(ADMIN_PAGE + 1);
  if (from !== undefined) query = query.where("charged_at", ">=", startOf(from));
  if (to !== undefined) query = query.where("charged_at", "<", startOf(to, "1 day"));
  if (gameId !== undefined) query = query.where("game_id", "=", gameId);
  const position: Position | undefined = after === undefined ? undefined : readCursor(after);
  if (position !== undefined) {
    const { instant, id } = position;
    query = query.where(sql<boolean>`(charged_at, id) < (${instant}, ${id}::uuid)`);
  }
  const rows = await query.execute();
  const page = rows.slice(0, ADMIN_PAGE);
  const last = rows.length > ADMIN_PAGE ? page.at(-1) : undefined;
  return {
    status: "found" as const,
    entries: page.map((row) => ({
      id: row.id,
      gameId: row.game_id,
      tournamentId: row.tournament_id,
      state: row.state,
      stake: row.stake,
      continuesPaid: Number(row.continues_paid),
      continuesApplied: row.continues_applied,
      chargedAt: row.charged_at.toISOString(),
      startedAt: row.started_at?.toISOString() ?? null,
      endedAt: row.ended_at?.toISOString() ?? null,
      outcome: row.outcome,
      score: row.score,
      performance: row.performance,
      payout: row.payout,
      refund: row.refund_amount,
      failure: row.refund_reason,
    })),
    next: last === undefined ? null : writeCursor({ instant: last.charged_at, id: last.id }),
  };
}

/** The first instant of a day in UTC, or some time later. */
function startOf(day: string, later = "0 days") {
  return sql<Date>`((${day}::date + ${later}::interval) at time zone 'UTC')`;
}

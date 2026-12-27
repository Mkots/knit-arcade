import type { Database } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { SettledSession } from "./participants.ts";
import type { Refunded } from "./refund.ts";
import { after, LONGEST_LEASE_MS } from "./rules.ts";
import { OPEN_STATES, type SessionRow } from "./sessions.ts";

// The lines name neither the account nor a balance.

export function logStart(logger: Logger, { id, game_id: gameId }: SessionRow): void {
  logger.info({ sessionId: id, gameId }, "session charged");
}

export function logConfirmedStart(logger: Logger, session: SessionRow, now: Date): void {
  const { id, game_id: gameId, charged_at: chargedAt } = session;
  const waitedMs = now.getTime() - chargedAt.getTime();
  logger.info({ sessionId: id, gameId, waitedMs }, "session started");
}

export function logSettlement(logger: Logger, session: SettledSession): void {
  const { gameSessionId: sessionId, gameId, outcome, durationMs } = session;
  logger.info({ sessionId, gameId, outcome, durationMs }, "session settled");
}

export function logRefund(logger: Logger, { session, reason, now }: Refunded): void {
  const { id: sessionId, game_id: gameId, charged_at: chargedAt } = session;
  const durationMs = now.getTime() - chargedAt.getTime();
  // Nobody has ended the session, so a person has to find out what happened to the Game Server.
  const level = reason === "lease_expired" ? "error" : "info";
  logger[level]({ sessionId, gameId, reason, durationMs }, "session refunded");
}

/** The sweeper refunds a session a moment after its last lease has ended, so this is only an alarm if it does not. */
const TOLERANCE_MS = 30_000;

/** No refund comes later after the charge, unless the platform itself was down. It only lets the database skip old sessions. */
const LONGEST_REFUND_MS = 24 * 60 * 60 * 1000;

/** Writes the numbers of this moment, and raises an alarm once for each session that is open for too long. */
export function createNumbers(logger: Logger) {
  const alarmed = new Set<string>();
  let countedAt: Date | undefined;
  return async (database: Database, now: Date): Promise<void> => {
    const open = await database
      .selectFrom("platform.game_session")
      .select(["id", "state", "charged_at"])
      .where("state", "in", OPEN_STATES)
      .execute();
    const states = Object.fromEntries(
      OPEN_STATES.map((state) => [state, open.filter((session) => session.state === state).length]),
    );
    const refunds = await countRefunds(database, { after: countedAt ?? now, until: now });
    countedAt = now;
    // The refunds since the numbers before.
    logger.info({ open: states, refunds }, "session numbers");

    const limit = after(now, -(LONGEST_LEASE_MS + TOLERANCE_MS));
    const late = open.filter(({ charged_at: chargedAt }) => chargedAt <= limit);
    for (const { id } of late) {
      if (!alarmed.has(id)) logger.error({ sessionId: id }, "a session is open for too long");
    }
    alarmed.clear();
    for (const { id } of late) alarmed.add(id);
  };
}

/** The refunds of a span of time, by their reason. */
async function countRefunds(
  database: Database,
  span: { readonly after: Date; readonly until: Date },
): Promise<Readonly<Record<string, number>>> {
  const rows = await database
    .selectFrom("platform.game_session")
    .select(({ fn }) => ["refund_reason as reason", fn.countAll<string>().as("count")])
    .where("state", "=", "refunded")
    .where("charged_at", ">", after(span.after, -LONGEST_REFUND_MS))
    .where("ended_at", ">", span.after)
    .where("ended_at", "<=", span.until)
    .groupBy("refund_reason")
    .execute();
  return Object.fromEntries(rows.map(({ reason, count }) => [reason ?? "unknown", Number(count)]));
}

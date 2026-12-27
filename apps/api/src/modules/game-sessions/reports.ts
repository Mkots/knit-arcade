import type {
  SessionFailureReport,
  SessionLeaseAnswer,
  SessionLeaseReport,
  SessionReportErrorCode,
  SessionStartAnswer,
  SessionStartReport,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { findObjection } from "./closed-reports.ts";
import type { Dependencies } from "./dependencies.ts";
import { logConfirmedStart, logRefund } from "./observe.ts";
import { describeOffer, updateOffer } from "./offer.ts";
import { refund } from "./refund.ts";
import {
  after,
  DISCONNECT_SECONDS,
  LAST_OFFER_MS,
  LEASE_MS,
  LONGEST_GAME_MS,
  LONGEST_LEASE_MS,
  MAX_CONTINUES,
  RENEW_EVERY_SECONDS,
  secondsUntil,
} from "./rules.ts";
import { findAccountId, type LockedSession, lockSession } from "./sessions.ts";

/** What the Game Server gets. Refusals are values, because each of them is recorded. */
export type ReportOutcome<Answer> =
  | { readonly status: "accepted"; readonly answer: Answer; readonly replayed?: boolean }
  | { readonly status: "refused"; readonly code: SessionReportErrorCode };

const refused = (code: SessionReportErrorCode) => ({ status: "refused", code }) as const;

/** Binds a charged session to the instance that reports its start first. A repetition only renews the lease. */
export async function reportStart(
  { database, clock, logger }: Dependencies,
  id: string,
  { instanceId, moduleVersion }: SessionStartReport,
): Promise<ReportOutcome<SessionStartAnswer>> {
  return database.transaction().execute(async (tx) => {
    const session = await lockSession(tx, id);
    if (session === undefined) return refused("not_found");
    const isFirst = session.state === "charged";
    const objection = isFirst ? undefined : findObjection(session, instanceId);
    if (objection !== undefined) return refused(objection);

    const now = clock();
    const leaseUntil = extendLease(session, now);
    await tx
      .updateTable("platform.game_session")
      .set({
        lease_until: leaseUntil,
        ...(isFirst && {
          state: "active",
          started_at: now,
          instance_id: instanceId,
          module_version: moduleVersion,
        }),
      })
      .where("id", "=", id)
      .execute();
    if (isFirst) logConfirmedStart(logger, session, now);
    return { status: "accepted", answer: describeTimes(session, leaseUntil, now) } as const;
  });
}

/** Tells the Game Server when a player counts as gone, and when a game has to end. Then it reports the score so far as the result. */
// [impl:game-sessions/fr-016#1]
function describeTimes(
  { charged_at: chargedAt }: LockedSession,
  leaseUntil: Date,
  now: Date,
): SessionStartAnswer {
  const untilEnd = after(chargedAt, LONGEST_GAME_MS).getTime() - now.getTime();
  return {
    remainingSeconds: Math.floor(untilEnd / 1000),
    offerSeconds: secondsUntil(after(chargedAt, LAST_OFFER_MS), now),
    leaseSeconds: secondsUntil(leaseUntil, now),
    renewEverySeconds: RENEW_EVERY_SECONDS,
    disconnectSeconds: DISCONNECT_SECONDS,
    maxContinues: MAX_CONTINUES,
  };
}

/** Counts from the arrival of a report, and never goes beyond 900 seconds after the charge. */
// [impl:game-sessions/fr-008#1]
function extendLease({ charged_at: chargedAt }: LockedSession, now: Date): Date {
  const longest = after(chargedAt, LONGEST_LEASE_MS);
  const usual = after(now, LEASE_MS);
  return usual < longest ? usual : longest;
}

/** A sign of life, which also begins and ends the offer of a continue. */
export async function reportLease(
  { database, clock }: Dependencies,
  id: string,
  report: SessionLeaseReport,
): Promise<ReportOutcome<SessionLeaseAnswer>> {
  return database.transaction().execute(async (tx) => {
    const session = await lockSession(tx, id);
    if (session === undefined) return refused("not_found");
    const objection = findObjection(session, report.instanceId);
    if (objection !== undefined) return refused(objection);

    const now = clock();
    const leaseUntil = extendLease(session, now);
    const isOverdue = report.sequence < session.lease_sequence;
    const { phase, offer } = isOverdue
      ? { phase: {}, offer: repeatOffer(session, report, now) }
      : updateOffer(session, report, await markApplied(tx, session, report), now);
    await tx
      .updateTable("platform.game_session")
      .set({
        lease_until: leaseUntil,
        ...phase,
        ...(!isOverdue && { lease_sequence: report.sequence }),
      })
      .where("id", "=", id)
      .execute();
    const answer = { leaseSeconds: secondsUntil(leaseUntil, now), offer };
    return { status: "accepted", answer } as const;
  });
}

/** A renewal that was overtaken by a newer one changes nothing, but its question still gets the present times. */
function repeatOffer(
  session: LockedSession,
  report: SessionLeaseReport,
  now: Date,
): SessionLeaseAnswer["offer"] {
  const isPresent =
    report.phase === "awaiting_continue" && report.offer.number === session.offer_number;
  return isPresent ? describeOffer(session, now) : null;
}

/** Notes which of the bought continues the game has applied, and returns how many there are. */
async function markApplied(
  tx: Transaction,
  { id, continues }: LockedSession,
  { continuesApplied }: SessionLeaseReport,
): Promise<number> {
  const named = continues.filter(({ number }) => number <= continuesApplied);
  if (named.some(({ state }) => state === "bought")) {
    await tx
      .updateTable("platform.game_session_continue")
      .set({ state: "applied" })
      .where("session_id", "=", id)
      .where("number", "<=", continuesApplied)
      .execute();
  }
  return continues.filter(({ number, state }) => number <= continuesApplied || state === "applied")
    .length;
}

/** The Game Server cannot bring the session to a result, so everything is returned. */
export async function reportFailure(
  dependencies: Dependencies,
  id: string,
  { instanceId, reason }: SessionFailureReport,
): Promise<ReportOutcome<{ readonly state: "refunded" }>> {
  const { database, accounts, clock, wake, logger } = dependencies;
  const outcome = await database.transaction().execute(async (tx) => {
    const accountId = await findAccountId(tx, id);
    if (accountId === undefined) return refused("not_found");
    await accounts.lockAccount(tx, accountId);
    const session = await lockSession(tx, id);
    if (session === undefined) return refused("not_found");
    const objection = findObjection(session, instanceId);
    if (objection !== undefined) return refused(objection);
    return refund(tx, dependencies, session, { reason, now: clock() });
  });
  if (outcome.status === "refused") return outcome;
  wake();
  logRefund(logger, outcome);
  return { status: "accepted", answer: { state: "refunded" } };
}

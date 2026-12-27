import { createHash } from "node:crypto";

import type { SessionReportErrorCode, SessionResultReport } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { findObjection } from "./closed-reports.ts";
import type { Dependencies } from "./dependencies.ts";
import { publishSettlement, readStake } from "./events.ts";
import { logSettlement } from "./observe.ts";
import type { SettledSession } from "./participants.ts";
import type { ReportOutcome } from "./reports.ts";
import { acceptResult, type ResultForm } from "./result-limits.ts";
import { continuePrice, payout, spend } from "./rules.ts";
import { describePosting, findAccountId, type LockedSession, lockSession } from "./sessions.ts";

const refused = (code: SessionReportErrorCode) => ({ status: "refused", code }) as const;

/** The report of a result: ends the session with everything it is worth, or answers a repetition as the first time. */
export async function reportResult(
  dependencies: Dependencies,
  id: string,
  report: ResultForm,
): Promise<ReportOutcome<{ readonly state: "settled" }>> {
  const { database, accounts, clock, wake, logger } = dependencies;
  const outcome = await database.transaction().execute(async (tx) => {
    const accountId = await findAccountId(tx, id);
    if (accountId === undefined) return refused("not_found");
    // Whatever its state: a session of a player who was blocked meanwhile is settled like any other.
    await accounts.lockAccount(tx, accountId);
    const session = await lockSession(tx, id);
    if (session === undefined) return refused("not_found");

    const digest = createDigest(report);
    if (session.result_id === report.resultId.toLowerCase()) {
      const isSame = session.result_digest?.equals(digest) === true;
      return isSame ? ({ status: "replayed" } as const) : refused("idempotency_conflict");
    }
    const objection = findObjection(session, report.instanceId);
    if (objection !== undefined) return refused(objection);
    const now = clock();
    const result = acceptResult(report, session, now);
    if (result === undefined) return refused("invalid_result");
    return settle(tx, dependencies, session, { result, digest, now });
  });
  if (outcome.status === "refused") return outcome;
  if (outcome.status === "settled") {
    wake();
    logSettlement(logger, outcome.session);
  }
  const answer = { state: "settled" } as const;
  return { status: "accepted", answer, replayed: outcome.status === "replayed" };
}

interface AcceptedResult {
  readonly result: SessionResultReport;
  readonly digest: Buffer;
  readonly now: Date;
}

/** The one transaction with everything that a session is worth. An error of any part undoes all of it. */
// [impl:game-sessions/fr-015#1]
async function settle(
  tx: Transaction,
  { wallet, participants, publish }: Dependencies,
  session: LockedSession,
  { result, digest, now }: AcceptedResult,
) {
  const settled = describeSettled(session, result, now);
  // Before the participants in any case, also if nothing is paid, because they rely on it.
  await wallet.lockWallets(tx, [session.account_id]);
  if (settled.payout > 0) {
    await wallet.post(tx, describePosting(session, "payout", settled.payout));
  }
  await returnUnusedContinues(tx, wallet, session, result.continuesApplied);

  const effects: Record<string, unknown> = {};
  for (const participant of participants) {
    // One transaction, and the order of the locks.
    // oxlint-disable-next-line eslint/no-await-in-loop
    effects[participant.name] = await participant.settle(tx, settled);
  }

  await tx
    .updateTable("platform.game_session")
    .set({
      state: "settled",
      ended_at: now,
      offer_number: null,
      offer_until: null,
      result_id: result.resultId,
      result_digest: digest,
      outcome: result.outcome,
      score: result.score,
      performance: result.performance,
      continues_applied: result.continuesApplied,
      duration_ms: result.durationMs,
      metrics: JSON.stringify(result.metrics),
      spend: settled.spend,
      payout: settled.payout,
      effects: JSON.stringify(effects),
    })
    .where("id", "=", session.id)
    .execute();
  await publishSettlement(tx, publish, settled);
  return { status: "settled", session: settled } as const;
}

function describeSettled(
  session: LockedSession,
  { continuesApplied, outcome, score, performance, durationMs }: SessionResultReport,
  now: Date,
): SettledSession {
  const { stake } = session;
  return {
    gameSessionId: session.id,
    accountId: session.account_id,
    gameId: session.game_id,
    definitionVersion: session.definition_version,
    tournamentId: session.tournament_id,
    chargedAt: session.charged_at,
    settledAt: now,
    stake: readStake(stake),
    continuesApplied,
    spend: spend(stake, continuesApplied),
    outcome,
    score,
    performance,
    payout: payout(stake, performance),
    durationMs,
  };
}

/** The result decides which continues were applied, also if a sign of life said something else before. */
// [impl:game-sessions/fr-011#1]
async function returnUnusedContinues(
  tx: Transaction,
  wallet: Dependencies["wallet"],
  session: LockedSession,
  applied: number,
): Promise<void> {
  if (session.continues.length === 0) return;
  await tx
    .updateTable("platform.game_session_continue")
    .set((column) => ({
      state: column.case().when("number", "<=", applied).then("applied").else("returned").end(),
    }))
    .where("session_id", "=", session.id)
    .execute();
  const unused = session.continues.length - applied;
  if (unused === 0) return;
  const amount = unused * continuePrice(session.stake);
  await wallet.post(tx, describePosting(session, "continue-refund", amount));
}

const sorted = (value: object) =>
  Object.entries(value).toSorted(([one], [other]) => (one < other ? -1 : 1));

/** The same for each repetition of a report, whatever the order of its fields. */
function createDigest({ metrics, ...report }: ResultForm): Buffer {
  const content = JSON.stringify([sorted(report), sorted(metrics)]);
  return createHash("sha256").update(content).digest();
}

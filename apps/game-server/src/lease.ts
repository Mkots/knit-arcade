import type { SessionReportErrorCode } from "@knit-arcade/contracts";

import { failSession, hasEnded } from "./ends.ts";
import { type Lease, pauseBefore } from "./reports.ts";
import { type PlayContext, type RunningSession, setTimer, stopTimer } from "./running-session.ts";

/** Begins with the game. The first renewals of many sessions are spread over the interval. */
export function startLease(session: RunningSession, context: PlayContext): void {
  const delay = session.renewEveryMs * context.random();
  setTimer(session, context, "lease", delay, () => void renewLease(session, context));
}

/** Tells the platform that the session is alive, now and in each interval from now on. */
// [impl:game-server/fr-016#1]
export async function renewLease(session: RunningSession, context: PlayContext): Promise<void> {
  session.leaseSequence += 1;
  const sequence = session.leaseSequence;
  const renewAfter = (delay: number): void =>
    setTimer(session, context, "lease", delay, () => void renewLease(session, context));
  renewAfter(session.renewEveryMs);

  const lease = describeLease(session, sequence);
  const answer = await context.reports.lease(session.key, lease);
  if (answer.status === "refused") return handleRefusal(session, context, answer.code);
  if (answer.status === "accepted") {
    session.leaseFailures = 0;
    if (lease.phase === "awaiting_continue") session.onOffer?.(answer.content.offer);
    return;
  }
  // A newer renewal already does what a repetition would do, and so does the end of the session.
  if (sequence !== session.leaseSequence || !session.timers.has("lease")) return;
  const pause = pauseBefore(session.leaseFailures, context.random);
  session.leaseFailures += 1;
  renewAfter(Math.min(pause, session.renewEveryMs));
}

function describeLease(session: RunningSession, sequence: number): Lease {
  const { state, continuesApplied } = session;
  if (state === "asking" || state === "offered") {
    const number = continuesApplied === 0 ? 1 : 2;
    return { sequence, continuesApplied, phase: "awaiting_continue", offer: { number } };
  }
  return { sequence, continuesApplied, phase: state === "paused" ? "paused" : "running" };
}

function handleRefusal(
  session: RunningSession,
  context: PlayContext,
  code: SessionReportErrorCode,
): void {
  // The answer to the result says the rest.
  if (hasEnded(session)) return stopTimer(session, "lease");
  switch (code) {
    case "session_closed":
      return failSession(session, context, "session_closed");
    case "invalid_request":
    case "invalid_result":
    case "idempotency_conflict":
      return failSession(session, context, "failed", "module_crash");
    case "not_found":
    case "not_started":
    case "wrong_instance":
      return failSession(session, context, "unknown_session");
    case "invalid_credential":
      // An operator can still repair it while the lease lasts. The reports have raised the alarm.
      return;
  }
}

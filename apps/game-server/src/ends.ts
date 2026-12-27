import type { ByeReason } from "@knit-arcade/play-protocol";

import type { FailureReason } from "./reports.ts";
import {
  forgetSession,
  type PlayContext,
  type RunningSession,
  setTimer,
  stopTimer,
  tellWorker,
} from "./running-session.ts";
import type { FinalResult } from "./worker-messages.ts";

type Outcome = "completed" | "defeated" | "abandoned";

/** So long, a page that returns gets the result again. */
const KEEP_RESULT_MS = 5 * 60_000;
/** So long after an offer, a ticket that was on its way still gets its answer. */
const FAREWELL_MS = 2000;

export function hasEnded({ state }: RunningSession): boolean {
  return state === "ended" || state === "failed";
}

/** Ends the session because the player leaves or a time is over. */
export function leave(session: RunningSession, context: PlayContext): void {
  if (session.defeat !== undefined) endSession(session, context, "defeated", session.defeat);
  else if (!hasEnded(session) && !session.isFinishing) {
    session.isFinishing = true;
    // The worker handles everything in its order. If the game is over by its rules at this moment, that end stands.
    tellWorker(session, context, "finish");
  }
}

/** The one end of a session with a result. Whatever comes later changes nothing. */
// [impl:game-server/fr-014#1]
export function endSession(
  session: RunningSession,
  context: PlayContext,
  outcome: Outcome,
  final: FinalResult,
): void {
  if (hasEnded(session)) return;
  const { connection } = session;
  const wasOffered = session.state === "offered";
  const { score, performance } = final;
  const result = { type: "ended", outcome, score, performance } as const;
  session.result = result;
  closeState(session, context, "ended");
  connection?.send(result);
  if (session.mode === "demo") {
    connection?.close("ended");
    forgetSession(session, context);
    return;
  }
  if (wasOffered)
    setTimer(session, context, "farewell", FAREWELL_MS, () => connection?.close("ended"));
  else connection?.close("ended");
  void report(session, context, { outcome, ...final });
}

/** Ends the session without a result, and reports the failure if there is a reason for one. */
export function failSession(
  session: RunningSession,
  context: PlayContext,
  bye: ByeReason,
  reason?: FailureReason,
): void {
  if (hasEnded(session)) return;
  context.numbers.of(session.gameId)?.countFailure();
  closeState(session, context, "failed");
  stopTimer(session, "lease");
  session.connection?.close(bye);
  session.connection = undefined;
  if (session.mode === "demo" || reason === undefined) forgetSession(session, context);
  else void reportFailure(session, context, reason);
}

function closeState(
  session: RunningSession,
  context: PlayContext,
  state: "ended" | "failed",
): void {
  session.state = state;
  session.inbox = [];
  session.offer = undefined;
  session.onOffer = undefined;
  for (const name of ["forget", "confirmation", "limit", "interruption", "offer"] as const) {
    stopTimer(session, name);
  }
  session.place.release();
  tellWorker(session, context, "drop");
}

/** Reports the result. The lease is renewed until this is over. */
async function report(
  session: RunningSession,
  context: PlayContext,
  { outcome, ...final }: FinalResult & { readonly outcome: Outcome },
): Promise<void> {
  const { clock, reports } = context;
  const endedAt = clock.now();
  const { continuesApplied } = session;
  const answer = await reports.result(session.key, { outcome, ...final, continuesApplied });
  stopTimer(session, "lease");
  if (answer === "invalid") {
    session.state = "failed";
    context.numbers.of(session.gameId)?.countFailure();
    await reportFailure(session, context, "module_crash");
    return;
  }
  setTimer(session, context, "forget", endedAt + KEEP_RESULT_MS - clock.now(), () =>
    forgetSession(session, context),
  );
}

async function reportFailure(
  session: RunningSession,
  context: PlayContext,
  reason: FailureReason,
): Promise<void> {
  await context.reports.failure(session.key, reason);
  forgetSession(session, context);
}

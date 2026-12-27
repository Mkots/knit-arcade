import type { SessionLeaseAnswer } from "@knit-arcade/contracts";
import { type ServerMessage, START_TIMEOUT_MS } from "@knit-arcade/play-protocol";

import { endSession, hasEnded } from "./ends.ts";
import { renewLease } from "./lease.ts";
import {
  type PlayContext,
  type RunningSession,
  setTimer,
  stopTimer,
  tellWorker,
} from "./running-session.ts";
import { isTicketFor } from "./tickets.ts";
import type { FinalResult } from "./worker-messages.ts";

interface Defeat {
  readonly continueAllowed: boolean;
  readonly result: FinalResult;
}

/** The game is lost. A paid one may go on, if its rules and the platform allow it. */
// [impl:game-server/fr-013#1]
export function handleDefeat(session: RunningSession, context: PlayContext, defeat: Defeat): void {
  const end = (): void => endSession(session, context, "defeated", defeat.result);
  const isContinuePossible =
    defeat.continueAllowed && session.continuesApplied < session.maxContinues;
  // Who has already left does not want to go on.
  if (!isContinuePossible || session.isFinishing) return end();

  session.state = "asking";
  session.defeat = defeat.result;
  // The time of an offer goes on without a connection, unlike a pause.
  stopTimer(session, "interruption");
  session.onOffer = (offer) => {
    if (offer === null || offer.number !== session.continuesApplied + 1) end();
    else makeOffer(session, context, offer);
  };
  setTimer(session, context, "offer", START_TIMEOUT_MS, end);
  void renewLease(session, context);
}

function makeOffer(
  session: RunningSession,
  context: PlayContext,
  { number, buySeconds, holdSeconds }: NonNullable<SessionLeaseAnswer["offer"]>,
): void {
  // Repeating the question does not extend the offer.
  session.onOffer = undefined;
  session.state = "offered";
  const expiresAt = context.clock.now() + buySeconds * 1000;
  session.offer = {
    number,
    continuesLeft: session.maxContinues - session.continuesApplied,
    expiresAt,
  };
  setTimer(session, context, "offer", holdSeconds * 1000, () => {
    if (session.defeat !== undefined) endSession(session, context, "defeated", session.defeat);
  });
  const offer = describeOffer(session, context);
  if (offer !== undefined && session.greeting === undefined) {
    session.connection?.send({ type: "continue_offered", ...offer });
  }
}

/** The offer with the time that is left of it. */
export function describeOffer({ offer }: RunningSession, { clock }: PlayContext) {
  if (offer === undefined) return undefined;
  const { number, continuesLeft, expiresAt } = offer;
  return { number, continuesLeft, expiresInMs: Math.max(0, Math.round(expiresAt - clock.now())) };
}

/** Applies a paid continue, if the ticket is for the present offer. */
export function applyContinue(session: RunningSession, context: PlayContext, ticket: string): void {
  const answer = (message: Extract<ServerMessage, { type: "error" | "continued" }>): void =>
    session.connection?.send(message);
  const applied = session.appliedTickets.get(ticket);
  if (applied !== undefined) return answer({ type: "continued", number: applied });
  if (hasEnded(session) || session.offer === undefined) {
    return answer({ type: "error", code: "continue_expired" });
  }
  const { number } = session.offer;
  if (!isForThisOffer(session, context, ticket, number)) {
    return answer({ type: "error", code: "continue_invalid" });
  }

  stopTimer(session, "offer");
  session.state = "running";
  session.offer = undefined;
  session.defeat = undefined;
  session.appliedTickets.set(ticket, number);
  session.continuesApplied = number;
  tellWorker(session, context, "continue");
  answer({ type: "continued", number });
  void renewLease(session, context);
}

function isForThisOffer(
  session: RunningSession,
  { tickets, workers }: PlayContext,
  ticket: string,
  number: number,
): boolean {
  const { gameId, key } = session;
  const use = tickets.use(ticket);
  if (use.status !== "accepted") return false;
  const { claims } = use;
  const isContinue = claims.purpose === "continue" && claims.continue === number;
  const version = workers.get(gameId)?.version();
  return isContinue && claims.sid === key && isTicketFor(claims, gameId, version);
}

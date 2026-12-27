import type { SessionLeaseAnswer, SessionLeaseReport } from "@knit-arcade/contracts";

import {
  after,
  LAST_OFFER_MS,
  MAX_CONTINUES,
  OFFER_MS,
  OFFER_TICKET_MS,
  secondsUntil,
} from "./rules.ts";
import type { LockedSession } from "./sessions.ts";

type Phase = Pick<LockedSession, "state" | "offer_number" | "offer_until">;

interface LeaseEffect {
  /** The columns of the session that a renewal changes. */
  readonly phase: Phase;
  /** Only for a renewal that asks for an offer. */
  readonly offer: SessionLeaseAnswer["offer"];
}

/**
 * What a renewal changes about the offer of a continue. An offer begins with the first renewal that asks for it, and is over when
 * the game goes on without a purchase, when it has applied the bought continue, or with the end of the session.
 */
export function updateOffer(
  session: LockedSession,
  report: SessionLeaseReport,
  /** Continues that the game has applied, as this and earlier renewals said. */
  applied: number,
  now: Date,
): LeaseEffect {
  const current: Phase = {
    state: session.state,
    offer_number: session.offer_number,
    offer_until: session.offer_until,
  };
  const none: Phase = { state: "active", offer_number: null, offer_until: null };
  const isApplied = current.offer_number !== null && current.offer_number <= applied;
  const phase = isApplied ? none : current;

  if (report.phase !== "awaiting_continue") {
    // While a bought continue is not applied, the state is `active`, and its offer stays for the ticket.
    return { phase: phase.state === "awaiting_continue" ? none : phase, offer: null };
  }
  const { number } = report.offer;
  if (phase.offer_number === number) return { phase, offer: describeOffer(phase, now) };

  const isPossible =
    phase.offer_number === null &&
    number === applied + 1 &&
    number <= MAX_CONTINUES &&
    !session.continues.some((bought) => bought.number === number) &&
    now.getTime() - session.charged_at.getTime() <= LAST_OFFER_MS;
  if (!isPossible) return { phase, offer: null };
  const offered: Phase = {
    state: "awaiting_continue",
    offer_number: number,
    offer_until: after(now, OFFER_MS),
  };
  return { phase: offered, offer: describeOffer(offered, now) };
}

/** The times that are left of an offer. Repeating a renewal does not extend them. */
export function describeOffer(
  { offer_number: number, offer_until: until }: Phase,
  now: Date,
): SessionLeaseAnswer["offer"] {
  if (until === null || (number !== 1 && number !== 2)) return null;
  return {
    number,
    buySeconds: secondsUntil(until, now),
    holdSeconds: secondsUntil(after(until, OFFER_TICKET_MS), now),
  };
}

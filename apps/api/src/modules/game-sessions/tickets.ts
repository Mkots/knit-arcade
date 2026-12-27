import { signTicket, type TicketSubject } from "@knit-arcade/game-tickets";

import type { Dependencies } from "./dependencies.ts";
import { hasEnded, type LockedSession } from "./sessions.ts";

interface Tickets {
  /** To start the game, or to return to it. */
  readonly ticket: string;
  /** To apply a continue that was paid and not applied yet. */
  readonly continueTicket: string | null;
}

/** Signs what the state of the session allows, or nothing after its end. A ticket names neither the player nor any value. */
// [impl:game-sessions/fr-007#1]
export function createTickets(
  { ticketKey, clock }: Pick<Dependencies, "ticketKey" | "clock">,
  session: LockedSession,
): Tickets | undefined {
  if (hasEnded(session)) return undefined;
  const sign = (purpose: Purpose): string =>
    signTicket(
      {
        sid: session.id,
        gid: session.game_id,
        mod: session.module_id,
        major: session.module_major,
        ...purpose,
      },
      { ...ticketKey, now: clock() },
    );
  const isPaid = session.continues.some(
    ({ number, state }) => number === session.offer_number && state === "bought",
  );
  const number = session.offer_number === 1 ? 1 : 2;
  return {
    ticket: sign({ purpose: session.state === "charged" ? "start" : "resume" }),
    continueTicket: isPaid ? sign({ purpose: "continue", continue: number }) : null,
  };
}

type Purpose =
  | Pick<Extract<TicketSubject, { purpose: "start" | "resume" }>, "purpose">
  | Pick<Extract<TicketSubject, { purpose: "continue" }>, "purpose" | "continue">;

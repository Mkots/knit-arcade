import { type TicketClaims, type TicketPublicKeys, verifyTicket } from "@knit-arcade/game-tickets";

import type { Clock } from "./clock.ts";

type TicketUse =
  | { readonly status: "accepted"; readonly claims: TicketClaims }
  | { readonly status: "invalid" | "expired" | "used" };

export interface Tickets {
  /** Checks a ticket and uses it up. Both happen at once, so a ticket that arrives twice is accepted once. */
  readonly use: (ticket: string) => TicketUse;
}

export function createTickets(publicKeys: TicketPublicKeys, clock: Clock): Tickets {
  /** The moment at which each used ticket expires. */
  const used = new Map<string, number>();

  function forgetExpired(now: number): void {
    for (const [id, expiresAt] of used) if (expiresAt <= now) used.delete(id);
  }

  return {
    use: (ticket) => {
      const now = clock.date();
      const check = verifyTicket(ticket, { publicKeys, now });
      if (check.status !== "valid") return { status: check.status };
      const { claims } = check;
      forgetExpired(now.getTime());
      if (used.has(claims.jti)) return { status: "used" };
      used.set(claims.jti, claims.exp * 1000);
      return { status: "accepted", claims };
    },
  };
}

/** Whether a ticket is for this game and this major version of its module. */
export function isTicketFor(claims: TicketClaims, gameId: string, version = ""): boolean {
  return claims.gid === gameId && claims.mod === gameId && claims.major === readMajor(version);
}

export function readMajor(version: string): number {
  return Number(version.split(".")[0]);
}

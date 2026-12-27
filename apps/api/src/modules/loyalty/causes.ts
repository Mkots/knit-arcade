import type { LoyaltyCause, TournamentFinalized } from "@knit-arcade/contracts";

import { toDay } from "../../utc-day.ts";
import type { SettledSession } from "../game-sessions/index.ts";
import { ACTIVE_DAY_BASE } from "./calculate.ts";

/** Something that a player gets stitches for, at most once. */
export interface Cause {
  readonly kind: LoyaltyCause;
  /** Unique for the player and the kind. */
  readonly id: string;
  /** The session or the tournament that the page can lead to. */
  readonly referenceId: string;
  readonly base: number;
}

/** The causes of one player that share the instant that decides about their factors. */
export interface Occasion {
  readonly accountId: string;
  readonly decidedAt: Date;
  readonly causes: readonly Cause[];
}

/**
 * The spend and the active day of a session. Together with the entry of a finalized tournament, these are all causes. A refund, a returned
 * continue, a demo and a cancelled tournament never get here, so they are worth nothing.
 */
// [impl:loyalty/fr-003#1]
export function describeSession({
  gameSessionId,
  accountId,
  chargedAt,
  spend,
}: Pick<SettledSession, "gameSessionId" | "accountId" | "chargedAt" | "spend">) {
  const spent: Cause = {
    kind: "session",
    id: gameSessionId,
    referenceId: gameSessionId,
    base: spend,
  };
  // The first settlement of a day takes it, whichever session of this day it belongs to.
  // [impl:loyalty/fr-005#1]
  const activeDay: Cause = {
    kind: "active_day",
    id: toDay(chargedAt),
    referenceId: gameSessionId,
    base: ACTIVE_DAY_BASE,
  };
  return { accountId, decidedAt: chargedAt, causes: [spent, activeDay] } as const;
}

/** The entry of one player. `endedAt` is excluded, so the caller passes the last instant that belongs to the tournament. */
export function describeEntry(
  { tournamentId, entries }: Pick<TournamentFinalized, "tournamentId" | "entries">,
  accountId: string,
  lastInstant: Date,
): Occasion {
  const causes = entries
    .filter((entry) => entry.accountId === accountId)
    .map(({ entryId, amount }) => ({
      kind: "tournament_entry" as const,
      id: entryId,
      referenceId: tournamentId,
      base: amount,
    }));
  return { accountId, decidedAt: lastInstant, causes };
}

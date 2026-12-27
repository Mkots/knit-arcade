import type { GameSessionSettled, TournamentRefusalDetails } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

/** A tournament that stays in its state until the transaction ends. Only its guard knows what is in it. */
export type HeldTournament = object;

/**
 * Decides whether a paid session may be charged for a tournament. The module of the tournaments implements it, and the composition
 * root passes it.
 */
export interface SessionStartGuard {
  /** Locks the tournament for sharing, so that its closing waits, and refuses without an entry or for another game. */
  hold(
    tx: Transaction,
    attempt: {
      readonly accountId: string;
      readonly tournamentId: string;
      readonly gameId: string;
    },
  ): Promise<
    | { readonly status: "held"; readonly held: HeldTournament }
    | { readonly status: "refused"; readonly reason: TournamentRefusalDetails["reason"] }
  >;
  /** Compares the window of the tournament with the instant of the charge. Waits for nothing. */
  check(held: HeldTournament, chargedAt: Date): boolean;
}

/** A session that ended with a result. The instants decide about season, day and booster, so they are no text here. */
export type SettledSession = Readonly<
  Omit<GameSessionSettled, "chargedAt" | "settledAt"> & {
    accountId: string;
    chargedAt: Date;
    settledAt: Date;
  }
>;

/** What a participant returns for the display. No calculation reads it. */
type JsonObject = { readonly [key: string]: unknown };

/**
 * Grants something for a session inside of its settlement. An error undoes the settlement as a whole, and the Game Server repeats
 * it. The account, the session and the wallet are locked already.
 */
export interface SettlementParticipant {
  readonly name: "loyalty" | "progression" | "tournament";
  settle(tx: Transaction, session: SettledSession): Promise<JsonObject | null>;
}

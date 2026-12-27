/** The numbers of the economy for paid sessions. See docs/design/economy.md. */
export const MAX_CONTINUES = 2;
export const MAX_OPEN_SESSIONS = 120;
export const MAX_STARTS = 10;
export const STARTS_WINDOW_MS = 60_000;

/** A game has to start within this time after the charge. */
export const START_LIMIT_MS = 120_000;
/** The life of a session after each report that renews it, and its end at the latest, counted from the charge. */
export const LEASE_MS = 60_000;
export const LONGEST_LEASE_MS = 900_000;
/** The Game Server ends a game after this time with its present score. */
export const LONGEST_GAME_MS = 870_000;
/** Later than this after the charge, no continue is offered, so that a continue always leaves time to play. */
export const LAST_OFFER_MS = 780_000;
export const OFFER_MS = 30_000;
/** So much longer the Game Server waits for the ticket of a continue that was bought in the last moment. */
export const OFFER_TICKET_MS = 5000;
export const RENEW_EVERY_SECONDS = 10;
/** All interruptions of the connection together. */
export const DISCONNECT_SECONDS = 60;

export function continuePrice(stake: number): number {
  return stake / 2;
}

/** What the player paid for good: the stake and the continues that the game applied. */
export function spend(stake: number, continuesApplied: number): number {
  return stake + continuesApplied * continuePrice(stake);
}

// [impl:game-sessions/fr-014#1]
export function payout(stake: number, performance: number): number {
  return Math.floor((stake * performance * 3) / 2000);
}

export const isExpired = (chargedAt: Date, now: Date): boolean =>
  now.getTime() - chargedAt.getTime() >= START_LIMIT_MS;

/** Full seconds from now to an instant, at least 0. */
export function secondsUntil(instant: Date, now: Date): number {
  return Math.max(0, Math.floor((instant.getTime() - now.getTime()) / 1000));
}

export const after = (instant: Date, milliseconds: number): Date =>
  new Date(instant.getTime() + milliseconds);

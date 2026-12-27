/** What each exchange gives. Nobody can change it at run time, because it is a part of the economy. */
// [impl:currency-exchange/fr-001#1]
export const RATE = { stitches: 100, beads: 5 } as const;

/** The most stitches that one player can exchange on one day in UTC. */
export const DAILY_LIMIT = 5000;

/** What is left of a day. It is never negative, because a day can have started with a higher limit. */
export const restOfDay = (exchanged: number): number => Math.max(0, DAILY_LIMIT - exchanged);

/** The beads for an amount that `isPossibleAmount` accepts. */
export const beadsFor = (stitches: number): number => (stitches / RATE.stitches) * RATE.beads;

// [impl:currency-exchange/fr-002#1]
export const isPossibleAmount = (stitches: number): boolean =>
  Number.isSafeInteger(stitches) && stitches >= RATE.stitches && stitches % RATE.stitches === 0;

/** What a player with these stitches can exchange at once, if this much of the day is left. */
export const largestAmount = (stitches: number, remaining: number): number =>
  Math.min(stitches - (stitches % RATE.stitches), remaining);

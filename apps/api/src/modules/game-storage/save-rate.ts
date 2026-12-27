const SAVES_AT_ONCE = 5;
const REFILL_MS = 2000;
const CLEAN_UP_MS = 60_000;

export interface SaveRate {
  /** Takes a place for one save. Returns 0, or the milliseconds until there is one again. */
  take(accountId: string, gameId: string): number;
  /** How many buckets are not full. */
  size(): number;
}

/**
 * A bucket with 5 places for each account and game, which gets one back every 2 seconds. It protects the server and not the
 * document, so it is only kept in memory.
 */
// [impl:game-storage/fr-007#1]
export function createSaveRate(clock: () => Date): SaveRate {
  /** When each bucket is full again. One that is missing is full. */
  const buckets = new Map<string, number>();
  let nextCleanUp = 0;

  const removeFull = (now: number): void => {
    if (now < nextCleanUp) return;
    nextCleanUp = now + CLEAN_UP_MS;
    for (const [key, fullAt] of buckets) {
      if (fullAt <= now) buckets.delete(key);
    }
  };

  return {
    take: (accountId, gameId) => {
      const now = clock().getTime();
      removeFull(now);
      const key = `${accountId}/${gameId}`;
      const fullAt = Math.max(now, buckets.get(key) ?? now) + REFILL_MS;
      const waitMs = fullAt - now - SAVES_AT_ONCE * REFILL_MS;
      if (waitMs > 0) return waitMs;
      buckets.set(key, fullAt);
      return 0;
    },
    size: () => buckets.size,
  };
}

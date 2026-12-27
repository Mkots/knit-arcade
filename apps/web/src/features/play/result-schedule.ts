/** The refund of a session whose Game Server was lost takes up to 75 seconds. */
export const RESULT_TIMEOUT_MS = 90_000;
const QUICK_UNTIL_MS = 10_000;

/** When the page reads an ended session again, or undefined if it stops waiting for the value. */
export function nextReadMs(elapsedMs: number): number | undefined {
  if (elapsedMs >= RESULT_TIMEOUT_MS) return undefined;
  return elapsedMs < QUICK_UNTIL_MS ? 500 : Math.min(5000, RESULT_TIMEOUT_MS - elapsedMs);
}

/**
 * When the page asks what else a settled session led to, such as completed quests. This is decided a moment after the settlement, and all
 * features with such news share these instants.
 */
export const NEWS_AFTER_MS: readonly number[] = [1000, 2000, 4000, 6000, 9000];

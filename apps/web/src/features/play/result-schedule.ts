/** The refund of a session whose Game Server was lost takes up to 75 seconds. */
export const RESULT_TIMEOUT_MS = 90_000;
const QUICK_UNTIL_MS = 10_000;

/** Quests and achievements hear of a settlement a moment after it. News that come later are only on their own pages. */
const NEWS_AT_MS = [1000, 2000, 4000, 6000, 9000];

/** When the page asks for news again, or undefined after the last time. */
export function nextNewsMs(elapsedMs: number): number | undefined {
  const next = NEWS_AT_MS.find((instant) => instant > elapsedMs);
  return next === undefined ? undefined : next - elapsedMs;
}

/** When the page reads an ended session again, or undefined if it stops waiting for the value. */
export function nextReadMs(elapsedMs: number): number | undefined {
  if (elapsedMs >= RESULT_TIMEOUT_MS) return undefined;
  return elapsedMs < QUICK_UNTIL_MS ? 500 : Math.min(5000, RESULT_TIMEOUT_MS - elapsedMs);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The day in UTC, such as `2027-01-04`. */
export const toDay = (instant: Date): string => instant.toISOString().slice(0, 10);

/** When everything that counts for one day starts again. */
export function startOfNextDay(now: Date): string {
  return new Date(Date.parse(toDay(now)) + DAY_MS).toISOString();
}

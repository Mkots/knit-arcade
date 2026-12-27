const SEASON = /^(\d{4})-(0[1-9]|1[0-2])$/;

interface Bounds {
  readonly startsAt: Date;
  /** Excluded. The first instant of the next season. */
  readonly endsAt: Date;
}

/**
 * The season of a cause. Whoever creates a consequence passes the instant of its cause: a session that of its charge, and something
 * with a planned end the last millisecond before it.
 */
// [impl:seasons/fr-002#1]
export function seasonOf(instant: Date): string {
  // Year and month in UTC, whatever the time zone of the process.
  return instant.toISOString().slice(0, 7);
}

// [impl:seasons/fr-001#1]
export function boundsOf(seasonId: string): Bounds {
  return { startsAt: startOf(seasonId, 0), endsAt: startOf(seasonId, 1) };
}

export function seasonBefore(seasonId: string): string {
  return seasonOf(startOf(seasonId, -1));
}

export function seasonAfter(seasonId: string): string {
  return seasonOf(startOf(seasonId, 1));
}

/** The first instant of a month that lies `months` after the one of the season. */
function startOf(seasonId: string, months: number): Date {
  const [, year, month] = SEASON.exec(seasonId) ?? [];
  if (year === undefined || month === undefined) throw new RangeError(`${seasonId} is no season`);
  return new Date(Date.UTC(Number(year), Number(month) - 1 + months));
}

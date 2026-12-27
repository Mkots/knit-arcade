/** What decides about the place of a player in a season. */
export interface Standing {
  readonly accountId: string;
  readonly xp: number;
  /** When the present XP were reached. */
  readonly xpReachedAt: Date;
}

/**
 * More XP first, then those who reached them earlier, then the lower identifier. The query of the progression and the stored ranking have
 * the same order. Identifiers are in lower case, as PostgreSQL writes them.
 */
// [impl:leaderboards/fr-001#1]
export function seasonOrder(one: Standing, other: Standing): number {
  return (
    other.xp - one.xp ||
    one.xpReachedAt.getTime() - other.xpReachedAt.getTime() ||
    compareText(one.accountId, other.accountId)
  );
}

function compareText(one: string, other: string): number {
  if (one === other) return 0;
  return one < other ? -1 : 1;
}

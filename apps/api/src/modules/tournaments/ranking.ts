/** Somebody who paid, whether or not they played. */
export interface Entrant {
  readonly entryId: string;
  readonly accountId: string;
  readonly enteredAt: Date;
}

/** A valid attempt, already converted to its performance from 0 to 1000 by the rules of its game. */
export interface Attempt {
  readonly accountId: string;
  readonly performance: number;
  readonly chargedAt: Date;
}

/** What all attempts of one player come to. */
interface Total {
  readonly score: number;
  readonly attempts: number;
  readonly lastChargedAt: Date;
}

export interface Placed {
  readonly accountId: string;
  readonly place: number;
  readonly score: number;
  readonly attempts: number;
}

/** Adds the performances for each player. The stake is no part of an attempt here, so it cannot have an influence. */
// [impl:tournaments/fr-008#1]
export function addAttempts(attempts: readonly Attempt[]): ReadonlyMap<string, Total> {
  const totals = new Map<string, Total>();
  for (const { accountId, performance, chargedAt } of attempts) {
    const before = totals.get(accountId);
    totals.set(accountId, {
      score: (before?.score ?? 0) + performance,
      attempts: (before?.attempts ?? 0) + 1,
      lastChargedAt:
        before !== undefined && before.lastChargedAt > chargedAt ? before.lastChargedAt : chargedAt,
    });
  }
  return totals;
}

type Candidate = Entrant & Total;

/** The first difference decides. Identifiers of entries are unique and have the order in which they were made. */
function compare(one: Candidate, other: Candidate): number {
  return (
    other.score - one.score ||
    one.attempts - other.attempts ||
    one.lastChargedAt.getTime() - other.lastChargedAt.getTime() ||
    one.enteredAt.getTime() - other.enteredAt.getTime() ||
    (one.entryId < other.entryId ? -1 : 1)
  );
}

/** Everybody with a valid attempt in the order of the places. Live standings and final places both come from here. */
// [impl:tournaments/fr-009#1]
export function rankEntrants(
  entrants: readonly Entrant[],
  attempts: readonly Attempt[],
): readonly Placed[] {
  const totals = addAttempts(attempts);
  return entrants
    .flatMap((entrant) => {
      const total = totals.get(entrant.accountId);
      return total === undefined ? [] : [{ ...entrant, ...total }];
    })
    .toSorted(compare)
    .map(({ accountId, score, attempts: count }, index) => ({
      accountId,
      place: index + 1,
      score,
      attempts: count,
    }));
}

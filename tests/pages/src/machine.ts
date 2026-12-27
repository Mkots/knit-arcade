const DURATION_MS = 500;
const NUMBERS = 1000;

/** The computer has to sort so many lists in a second. It is about half of what the first one could do that ran the laboratory. */
export const REQUIRED_SCORE = 2500;

/** A short calculation, because the same page gets worse results on a slow or busy computer. */
export function scoreMachine(): number {
  const end = performance.now() + DURATION_MS;
  let rounds = 0;
  while (performance.now() < end) {
    // The same numbers in each round, in an order without a pattern.
    Array.from({ length: NUMBERS }, (_, index) => (index * 7919) % NUMBERS).toSorted(
      (a, b) => a - b,
    );
    rounds += 1;
  }
  return Math.round((rounds * 1000) / DURATION_MS);
}

import { nextInt, seedRandom } from "@knit-arcade/game-module";

import { CARDS, PAIRS } from "./messages.ts";

/** Shuffles two cards of each motif. Every order is equally likely, because `nextInt` favours no position. */
// [impl:memory-grid/fr-001#1]
export function dealCards(seed: string): readonly number[] {
  const deck = Array.from({ length: CARDS }, (_, index) => index % PAIRS);
  let random = seedRandom(seed);
  for (let last = CARDS - 1; last > 0; last -= 1) {
    const drawn = nextInt(random, last + 1);
    random = drawn.random;
    const [motif] = deck.splice(drawn.value, 1);
    // The drawn card goes behind the ones that are left.
    if (motif !== undefined) deck.push(motif);
  }
  return deck;
}

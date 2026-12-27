import { type Attempt, countPairs } from "./attempt.ts";
import { applyLimit } from "./limits.ts";
import { CARDS, PAIRS } from "./messages.ts";

type Answer = { readonly state: Attempt } | { readonly rejected: string };

/** Selects a card. A selection without effect is refused and leaves the attempt as it is. */
// [impl:memory-grid/fr-003#1]
export function selectCard(attempt: Attempt, card: number): Answer {
  if (attempt.phase !== "playing") return { rejected: "not_running" };
  if (card < 1 || card > CARDS) return { rejected: "unknown_card" };
  if (attempt.found.includes(card)) return { rejected: "card_already_found" };
  if (attempt.open.includes(card)) return { rejected: "card_already_open" };
  return { state: openCard(attempt, card) };
}

// [impl:memory-grid/fr-002#1]
function openCard(attempt: Attempt, card: number): Attempt {
  const number = (attempt.lastTurn?.number ?? 0) + 1;
  const [first, second] = attempt.open;
  // Two open cards were a mismatch. This selection closes them and begins the next turn.
  if (first === undefined || second !== undefined) {
    return { ...attempt, open: [card], lastTurn: { number, kind: "opened", cards: [card] } };
  }
  const cards = [first, card];
  if (attempt.deck[first - 1] === attempt.deck[card - 1]) {
    const found = [...attempt.found, ...cards];
    return {
      ...attempt,
      open: [],
      found,
      lastTurn: { number, kind: "pair", cards },
      phase: countPairs({ found }) === PAIRS ? "completed" : "playing",
    };
  }
  return applyLimit({
    ...attempt,
    open: cards,
    mismatches: attempt.mismatches + 1,
    lastTurn: { number, kind: "mismatch", cards },
  });
}

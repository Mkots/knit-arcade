import { type Attempt, startAttempt } from "./attempt.ts";
import memoryGrid from "./index.ts";
import { CARDS } from "./messages.ts";

// Attempts for tests, whose cards are known: 1 and 2 are a pair, 3 and 4 are the next one, and so on up to 15 and 16.

export const knownAttempt: Attempt = startAttempt(
  Array.from({ length: CARDS }, (_, index) => Math.floor(index / 2)),
);

/** Selects these cards one after the other. Each selection has to have an effect. */
export function select(attempt: Attempt, ...cards: readonly number[]): Attempt {
  return cards.reduce((state, card) => {
    const answer = trySelect(state, card);
    if ("rejected" in answer) throw new Error(`Card ${card} was refused: ${answer.rejected}`);
    return answer.state;
  }, attempt);
}

export function trySelect(attempt: Attempt, card: number): ReturnType<typeof memoryGrid.onCommand> {
  const elapsedMs = attempt.elapsedSeconds * 1000;
  return memoryGrid.onCommand(attempt, { kind: "open", card }, { elapsedMs });
}

/** Finds this many pairs, from the first one on. */
export function findPairs(attempt: Attempt, count: number): Attempt {
  let state = attempt;
  for (let pair = 0; pair < count; pair += 1) {
    const card = state.found.length + 1;
    // An open card cannot be the first one of a turn.
    state = select(state, ...(state.open.includes(card) ? [card + 1, card] : [card, card + 1]));
  }
  return state;
}

/** Makes this many mismatches with the last two pairs, whose cards then are still to be found. */
export function makeMismatches(attempt: Attempt, count: number): Attempt {
  let state = attempt;
  for (let made = 0; made < count; made += 1) {
    // Never one of the two cards that are open already.
    state = select(state, ...(state.open.includes(13) ? [14, 16] : [13, 15]));
  }
  return state;
}

/** Lets this many seconds of play time pass. */
export function pass(attempt: Attempt, seconds: number): Attempt {
  let state = attempt;
  for (let passed = 0; passed < seconds; passed += 1) {
    state = memoryGrid.tick?.(state, { elapsedMs: (state.elapsedSeconds + 1) * 1000 }) ?? state;
  }
  return state;
}

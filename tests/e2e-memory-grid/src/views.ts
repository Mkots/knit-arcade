import type { CardView, MemoryGridView } from "@knit-arcade/memory-grid-server/messages";

// Views as the Game Server sends them, from the start to each end. The cards count from 1.

type Visible = Readonly<Record<number, CardView>>;

const MOTIFS = [0, 1, 2, 3, 4, 5, 6, 7];

function viewWith(visible: Visible, fields: Partial<MemoryGridView> = {}): MemoryGridView {
  return {
    cards: Array.from({ length: 16 }, (_, index) => visible[index + 1] ?? { state: "closed" }),
    pairs: 0,
    mismatches: 0,
    allowance: 10,
    remainingSeconds: 180,
    score: 0,
    lastTurn: null,
    ...fields,
  };
}

/** The first cards are found, both of a motif side by side. */
function foundPairs(count: number): Visible {
  return Object.fromEntries(
    MOTIFS.slice(0, count).flatMap((motif) => [
      [2 * motif + 1, { state: "found", motif }],
      [2 * motif + 2, { state: "found", motif }],
    ]),
  );
}

export const START = viewWith({});

/** A sheep in row 1, column 1. */
export const FIRST_CARD = viewWith(
  { 1: { state: "open", motif: 7 } },
  { remainingSeconds: 178, lastTurn: { number: 1, kind: "opened", cards: [1] } },
);

/** Beside a hat in row 2, column 2. */
export const MISMATCH = viewWith(
  { 1: { state: "open", motif: 7 }, 6: { state: "open", motif: 6 } },
  {
    mismatches: 1,
    remainingSeconds: 176,
    lastTurn: { number: 2, kind: "mismatch", cards: [1, 6] },
  },
);

/** The next turn, which found the balls of yarn in row 1, columns 1 and 2, and closed the two cards before. */
export const PAIR = viewWith(foundPairs(1), {
  pairs: 1,
  mismatches: 1,
  remainingSeconds: 172,
  score: 50,
  lastTurn: { number: 4, kind: "pair", cards: [1, 2] },
});

/** The tenth mismatch, with five pairs. */
export const OUT_OF_MISMATCHES = viewWith(
  { ...foundPairs(5), 11: { state: "open", motif: 5 }, 13: { state: "open", motif: 6 } },
  {
    pairs: 5,
    mismatches: 10,
    remainingSeconds: 90,
    score: 250,
    lastTurn: { number: 30, kind: "mismatch", cards: [11, 13] },
  },
);

/** The same board after a continue. */
export const CONTINUED: MemoryGridView = { ...OUT_OF_MISMATCHES, allowance: 13 };

export const TIME_OVER = viewWith(foundPairs(5), {
  pairs: 5,
  mismatches: 4,
  remainingSeconds: 0,
  score: 250,
  lastTurn: { number: 18, kind: "pair", cards: [9, 10] },
});

/** All pairs with three mismatches. */
export const COMPLETED = viewWith(foundPairs(8), {
  pairs: 8,
  mismatches: 3,
  remainingSeconds: 55,
  score: 820,
  lastTurn: { number: 22, kind: "pair", cards: [15, 16] },
});

export function withTime(view: MemoryGridView, remainingSeconds: number): MemoryGridView {
  return { ...view, remainingSeconds };
}

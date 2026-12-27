import { CELLS, indexOf, neighboursOf } from "./cells.ts";
import type { Position } from "./messages.ts";

/** The number of steps from one cell to every other one. */
export type Distances = (cell: Position) => number;

const UNKNOWN = Number.POSITIVE_INFINITY;
const BLOCKED = -1;

/** Counts the steps in four directions around the blocked cells. A cell without a way is infinitely far away. */
export function measureDistances(from: Position, blocked: readonly Position[]): Distances {
  const steps = CELLS.map(() => UNKNOWN);
  for (const cell of blocked) steps[indexOf(cell)] = BLOCKED;
  steps[indexOf(from)] = 0;
  const waiting = [from];
  // The list grows while it is read, so near cells come before far ones.
  for (const cell of waiting) {
    const next = (steps[indexOf(cell)] ?? 0) + 1;
    for (const neighbour of neighboursOf(cell)) {
      const index = indexOf(neighbour);
      if (steps[index] !== UNKNOWN) continue;
      steps[index] = next;
      waiting.push(neighbour);
    }
  }
  return (cell) => {
    const found = steps[indexOf(cell)] ?? BLOCKED;
    return found === BLOCKED ? UNKNOWN : found;
  };
}

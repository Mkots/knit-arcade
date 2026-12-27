import { nextInt, type Random } from "@knit-arcade/game-module";

export const LANES = 8;
/** Neighbouring lanes that each wave leaves free. */
export const PASSAGE_LANES = 3;
const LAST_PASSAGE = LANES - PASSAGE_LANES;
/** With at most 2 lanes, two successive passages always share one. */
const MAX_SHIFT = 2;

/** The first free lane of the first wave. */
export function drawFirstPassage(random: Random): { value: number; random: Random } {
  return nextInt(random, LAST_PASSAGE + 1);
}

/** The first free lane of the wave after one with this passage. */
// [impl:meteor-rush/fr-003#1]
export function drawNextPassage(
  passage: number,
  random: Random,
): { value: number; random: Random } {
  const first = Math.max(0, passage - MAX_SHIFT);
  const last = Math.min(LAST_PASSAGE, passage + MAX_SHIFT);
  const drawn = nextInt(random, last - first + 1);
  return { value: first + drawn.value, random: drawn.random };
}

/** The lanes that both passages have. Before the first wave only the next one counts. */
export function sharedLanes(passage: number | null, next: number): readonly number[] {
  const first = Math.max(passage ?? next, next);
  const last = Math.min(passage ?? next, next) + PASSAGE_LANES - 1;
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

/** The middle of a lane. */
export function laneX(lane: number): number {
  return 22.5 + 45 * lane;
}

import { nextInt, type Random } from "@knit-arcade/game-module";

import { FIELD, METEOR_RADIUS, STAR_RADIUS } from "./messages.ts";
import { drawNextPassage, laneX, LANES, PASSAGE_LANES } from "./passage.ts";
import { type FallingObject, type Run, START_Y } from "./state.ts";

interface Interval {
  /** Its first step. */
  readonly from: number;
  /** Steps between two waves. */
  readonly every: number;
  readonly meteors: number;
  /** Units that everything that appears in this interval falls in a step. */
  readonly fall: number;
}

const FIRST: Interval = { from: 0, every: 40, meteors: 2, fall: 10 };
/** The latest first. */
const LATER: readonly Interval[] = [
  { from: 1800, every: 20, meteors: 5, fall: 16 },
  { from: 1200, every: 24, meteors: 4, fall: 14 },
  { from: 600, every: 32, meteors: 3, fall: 12 },
];

export function intervalAt(step: number): Interval {
  return LATER.find(({ from }) => step >= from) ?? FIRST;
}

/** Lets a wave appear if it is time for one. */
// [impl:meteor-rush/fr-002#1]
export function addWave(run: Run): Run {
  const { from, every, meteors: count, fall } = intervalAt(run.step);
  if (run.step === 0 || (run.step - from) % every !== 0) return run;
  const { lanes, random } = drawLanes(run.nextPassage, count, run.random);
  const next = drawNextPassage(run.nextPassage, random);
  return {
    ...run,
    meteors: [
      ...run.meteors,
      ...lanes.map((lane, index) => ({
        id: run.lastId + 1 + index,
        x: laneX(lane),
        y: START_Y,
        fall,
      })),
    ],
    lastId: run.lastId + count,
    passage: run.nextPassage,
    nextPassage: next.value,
    random: next.random,
  };
}

/** Draws different lanes outside of a passage. */
function drawLanes(
  passage: number,
  count: number,
  random: Random,
): { lanes: readonly number[]; random: Random } {
  const free = Array.from({ length: LANES }, (_, lane) => lane).filter(
    (lane) => lane < passage || lane >= passage + PASSAGE_LANES,
  );
  const lanes: number[] = [];
  let left = random;
  while (lanes.length < count) {
    const drawn = nextInt(left, free.length);
    lanes.push(...free.splice(drawn.value, 1));
    left = drawn.random;
  }
  return { lanes, random: left };
}

/** Moves everything that falls, and takes away what is completely below the field. */
export function letFall(run: Run): Run {
  return {
    ...run,
    meteors: fallAll(run.meteors, METEOR_RADIUS),
    fallingStars: fallAll(run.fallingStars, STAR_RADIUS),
  };
}

function fallAll(objects: readonly FallingObject[], radius: number): readonly FallingObject[] {
  return objects
    .map((object) => ({ ...object, y: object.y + object.fall }))
    .filter(({ y }) => y - radius < FIELD.height);
}

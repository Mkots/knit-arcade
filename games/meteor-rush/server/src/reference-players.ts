import { nextInt, seedRandom } from "@knit-arcade/game-module";

import { FIELD, METEOR_RADIUS, type MeteorCommand, type MeteorView, SHIP } from "./messages.ts";
import { laneX, LANES } from "./passage.ts";

export type Skill = "weak" | "average" | "strong";

export interface ReferencePlayer {
  /** The commands for this step. Has to be called with the view of every step. */
  next(view: MeteorView): readonly MeteorCommand[];
}

interface Ability {
  /** Steps between something happening and the player seeing it. */
  readonly delay: number;
  /** Steps between two decisions. */
  readonly every: number;
  /** How many of 100 decisions the player misses. */
  readonly missed: number;
  /** Units beside the place that the player wants to go to, at most. */
  readonly aim: number;
  /** Units above the ship in which the player notices meteors. */
  readonly ahead: number;
}

/** Chosen until the medians were as the specification wants them. They say nothing about people. */
const ABILITIES: Readonly<Record<Skill, Ability>> = {
  weak: { delay: 8, every: 12, missed: 38, aim: 23, ahead: 220 },
  average: { delay: 6, every: 8, missed: 33, aim: 18, ahead: 260 },
  strong: { delay: 5, every: 7, missed: 20, aim: 14, ahead: 290 },
};

const COST_OF_DANGER = 1000;
const COST_OF_CROSSING = 400;
const WORTH_OF_A_STAR = 150;
/** So close to the middle of a meteor, a ship is hit. The player keeps a little more distance. */
const TOO_CLOSE = SHIP.radius + METEOR_RADIUS + 4;
const PLACES = Array.from({ length: LANES }, (_, lane) => laneX(lane));

/**
 * A program that plays with the view and the two commands alone, late and with mistakes like a person. The same seed and views
 * give the same commands.
 */
// [impl:meteor-rush/fr-021#1]
export function createReferencePlayer({
  skill,
  seed,
}: {
  readonly skill: Skill;
  readonly seed: string;
}): ReferencePlayer {
  const { delay, every, missed, aim, ahead } = ABILITIES[skill];
  const seen: MeteorView[] = [];
  let random = seedRandom(seed);
  const draw = (bound: number): number => {
    const drawn = nextInt(random, bound);
    random = drawn.random;
    return drawn.value;
  };
  return {
    next: (view) => {
      seen.push(view);
      if (seen.length <= delay) return [];
      const [known] = seen.splice(0, seen.length - delay);
      if (known === undefined || view.step % every !== 0) return [];
      if (draw(100) < missed) return [];
      return [{ kind: "target", x: findPlace(known, ahead) + draw(2 * aim + 1) - aim }];
    },
  };
}

/** The middle of the lane with the lowest cost. */
function findPlace(view: MeteorView, ahead: number): number {
  const costs = PLACES.map((place) => ({ place, cost: costOf(place, view, ahead) }));
  return costs.reduce((best, other) => (other.cost < best.cost ? other : best)).place;
}

function costOf(place: number, { ship, meteors, stars }: MeteorView, ahead: number): number {
  const near = meteors.filter(({ y }) => y > SHIP.y - ahead && y < SHIP.y + TOO_CLOSE);
  const [left, right] = place < ship.x ? [place, ship.x] : [ship.x, place];
  const dangers = near.map(({ x, y }) => {
    const nearness = 1 - Math.max(0, SHIP.y - y) / ahead;
    if (Math.abs(x - place) < TOO_CLOSE) return COST_OF_DANGER * nearness;
    const isInTheWay = x > left - TOO_CLOSE && x < right + TOO_CLOSE;
    return isInTheWay && y > SHIP.y - 2 * TOO_CLOSE ? COST_OF_CROSSING * nearness : 0;
  });
  const worth = stars
    .filter(({ x, y }) => x === place && y < SHIP.y)
    .map(({ y }) => WORTH_OF_A_STAR * (y / FIELD.height));
  return Math.abs(place - ship.x) / 4 + sum(dangers) - sum(worth);
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

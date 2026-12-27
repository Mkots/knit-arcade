import { nextInt, seedRandom } from "@knit-arcade/game-module";

const RANGE = 2 ** 32;

/** Why somebody draws. Each purpose has numbers of its own. */
const PURPOSES = ["start", "character", "day", "tournament"] as const;

const word = (value: number): string => value.toString(16).padStart(8, "0");

interface Origin {
  readonly seed: number;
  readonly player: number;
  /** The number of the day or the week. */
  readonly time: number;
  readonly purpose: (typeof PURPOSES)[number];
}

export interface Luck {
  /** From 0 up to 1, which is excluded. */
  readonly uniform: () => number;
  /** An integer from 0 to `bound - 1`. */
  readonly below: (bound: number) => number;
  readonly percent: (chance: number) => boolean;
  /** With a mean of 0 and a standard deviation of 1. */
  readonly normal: () => number;
  readonly poisson: (mean: number) => number;
}

/**
 * The luck of one player on one day. It depends on nothing else, so a changed number of the economy moves neither the luck of other
 * players nor that of a later day.
 */
export function createLuck({ seed, player, time, purpose }: Origin): Luck {
  let random = seedRandom(
    word(seed) + word(player) + word(time) + word(PURPOSES.indexOf(purpose) + 1),
  );
  const below = (bound: number): number => {
    const drawn = nextInt(random, bound);
    random = drawn.random;
    return drawn.value;
  };
  const uniform = (): number => below(RANGE) / RANGE;
  return {
    below,
    uniform,
    percent: (chance) => uniform() * 100 < chance,
    // The method of Box and Muller. The logarithm of 0 does not exist.
    normal: () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform()),
    // The method of Knuth: factors until their product is small enough.
    poisson: (mean) => {
      const end = Math.exp(-mean);
      let count = -1;
      for (let product = 1; product > end; product *= uniform()) count += 1;
      return count;
    },
  };
}

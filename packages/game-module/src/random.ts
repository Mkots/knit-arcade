/** The state of the random numbers. It is plain data and belongs into the state of the game. */
export interface Random {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly counter: number;
}

const RANGE = 2 ** 32;
/** After these rounds, similar seeds have nothing in common any more. */
const WARM_UP_ROUNDS = 15;

/** Starts random numbers from 32 hexadecimal digits. The same seed gives the same numbers. */
export function seedRandom(seed: string): Random {
  if (!/^[\da-f]{32}$/.test(seed)) throw new Error("A seed has 32 hexadecimal digits");
  const word = (index: number): number => Number.parseInt(seed.slice(index * 8, index * 8 + 8), 16);
  let random: Random = { a: word(0), b: word(1), c: word(2), counter: word(3) };
  for (let round = 0; round < WARM_UP_ROUNDS; round += 1) random = advance(random).random;
  return random;
}

/** A uniformly distributed integer from 0 to `bound − 1`, and the state for the next one. */
export function nextInt(
  random: Random,
  bound: number,
): { readonly value: number; readonly random: Random } {
  if (!Number.isInteger(bound) || bound < 1 || bound > RANGE) {
    throw new RangeError("The bound is an integer from 1 to 2^32");
  }
  // Numbers from here on would favour small values.
  const limit = RANGE - (RANGE % bound);
  let next = advance(random);
  while (next.value >= limit) next = advance(next.random);
  return { value: next.value % bound, random: next.random };
}

/** One round of sfc32. */
function advance({ a, b, c, counter }: Random): { value: number; random: Random } {
  const value = (a + b + counter) >>> 0;
  return {
    value,
    random: {
      a: (b ^ (b >>> 9)) >>> 0,
      b: (c + (c << 3)) >>> 0,
      c: (((c << 21) | (c >>> 11)) + value) >>> 0,
      counter: (counter + 1) >>> 0,
    },
  };
}

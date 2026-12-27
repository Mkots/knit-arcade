import { expect, it } from "vitest";

import { nextInt, type Random, seedRandom } from "./random.ts";

const SEED = "0123456789abcdef0123456789abcdef";

function draw(seed: string, bound: number, count: number): number[] {
  let random: Random = seedRandom(seed);
  return Array.from({ length: count }, () => {
    const next = nextInt(random, bound);
    random = next.random;
    return next.value;
  });
}

it("repeats the numbers of a seed, also after their state was copied", () => {
  expect(draw(SEED, 1000, 20)).toEqual(draw(SEED, 1000, 20));
  const started = seedRandom(SEED);
  expect(nextInt(structuredClone(started), 6)).toEqual(nextInt(started, 6));
});

it("has other numbers for a seed that differs in one digit", () => {
  expect(draw(SEED, 1000, 20)).not.toEqual(draw(SEED.replace(/f$/, "e"), 1000, 20));
});

it.each([2, 3, 6, 7, 52])("gives each of %i numbers equally often", (bound) => {
  const count = 60_000;
  const occurrences = new Map<number, number>();
  for (const value of draw(SEED, bound, count)) {
    occurrences.set(value, (occurrences.get(value) ?? 0) + 1);
  }
  expect([...occurrences.keys()].toSorted((a, b) => a - b)).toEqual(
    Array.from({ length: bound }, (_, value) => value),
  );
  const expected = count / bound;
  const deviation = [...occurrences.values()].reduce(
    (sum, found) => sum + (found - expected) ** 2 / expected,
    0,
  );
  // Chi-squared: the mean is bound − 1, and its standard deviation the square root of twice of that.
  expect(deviation).toBeLessThan(bound - 1 + 5 * Math.sqrt(2 * (bound - 1)));
});

it("does not favour small numbers for a bound close to the whole range", () => {
  // Without rejecting, the lower third would come twice as often as the others.
  const bound = 3 * 2 ** 30;
  const low = draw(SEED, bound, 30_000).filter((value) => value < 2 ** 30).length;
  expect(low / 30_000).toBeCloseTo(1 / 3, 1);
});

it.each(["", "0123", SEED.toUpperCase(), `${SEED}0`])("refuses the seed %j", (seed) => {
  expect(() => seedRandom(seed)).toThrow("32 hexadecimal digits");
});

it.each([0, -1, 1.5, Number.NaN, 2 ** 33])("refuses the bound %d", (bound) => {
  expect(() => nextInt(seedRandom(SEED), bound)).toThrow(RangeError);
});

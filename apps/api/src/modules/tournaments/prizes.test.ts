import { checkProperty } from "@knit-arcade/properties";
import { integer } from "fast-check";
import { describe, expect, it } from "vitest";

import { dividePool } from "./prizes.ts";

// [test:tournaments/fr-014#1]
describe("A pool of any size is divided without a rest", () => {
  it.each([
    [400, [200, 120, 80]],
    [150, [75, 45, 30]],
    // No tournament of today has such a pool.
    [151, [76, 45, 30]],
    [199, [101, 59, 39]],
    [3, [3, 0, 0]],
  ])("%i beads give %j", (pool, prizes) => {
    expect(dividePool(pool)).toEqual(prizes);
  });

  it("whatever the pool is", async () => {
    const pools = integer({ min: 0, max: 200_000_000 });
    await checkProperty("prizes add up to the pool", { arbitrary: pools }, (pool) => {
      const [first, second, third] = dividePool(pool);
      expect(first + second + third).toBe(pool);
      expect([first, second, third].every(Number.isSafeInteger)).toBe(true);
      expect(second * 100).toBeLessThanOrEqual(pool * 30);
      expect((second + 1) * 100).toBeGreaterThan(pool * 30);
      expect(third * 100).toBeLessThanOrEqual(pool * 20);
      expect((third + 1) * 100).toBeGreaterThan(pool * 20);
    });
  });
});

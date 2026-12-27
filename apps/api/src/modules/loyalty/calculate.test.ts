import { checkProperty } from "@knit-arcade/properties";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { calculateStitches } from "./calculate.ts";

const base = fc.integer({ min: 1, max: 10_000 });
const multiplier = fc.integer({ min: 100, max: 150 }).map((tens) => tens * 10);
const booster = fc.constantFrom(1000, 1500);

// [test:loyalty/fr-001#1]
describe("The stitches for an amount", () => {
  it.each([
    [75, 1100, 1500, 123],
    [75, 1000, 1500, 112],
    [20, 1000, 1000, 20],
    [10, 1010, 1000, 10],
    [200, 1500, 1500, 450],
    // Rounded after each factor, it would be 124.
    [77, 1090, 1500, 125],
  ])("%i with the factors %i and %i are %i", (spend, season, boost, stitches) => {
    expect(calculateStitches(spend, { multiplier: season, booster: boost })).toBe(stitches);
  });

  it("are the exact product without its fraction, at least the amount itself", async () => {
    const arbitrary = fc.record({ base, multiplier, booster });
    await checkProperty("Exact stitches", { arbitrary }, ({ base: amount, ...factors }) => {
      const stitches = calculateStitches(amount, factors);
      const exact = BigInt(amount) * BigInt(factors.multiplier) * BigInt(factors.booster);
      expect(BigInt(stitches)).toBe(exact / 1_000_000n);
      expect(stitches).toBeGreaterThanOrEqual(amount);
    });
  });

  it("never fall when the spend or a factor rises", async () => {
    const arbitrary = fc.record({ base, more: fc.nat(500), multiplier, booster });
    await checkProperty("Rising stitches", { arbitrary }, ({ more, ...each }) => {
      const stitches = calculateStitches(each.base, each);
      expect(calculateStitches(each.base + more, each)).toBeGreaterThanOrEqual(stitches);
      // The correction of a provisional grant is therefore never negative.
      expect(calculateStitches(each.base, { ...each, multiplier: 1000 })).toBeLessThanOrEqual(
        stitches,
      );
    });
  });
});

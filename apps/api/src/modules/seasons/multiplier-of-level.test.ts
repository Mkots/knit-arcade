import { checkProperty } from "@knit-arcade/properties";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { MAX_MULTIPLIER, multiplierOfLevel } from "./multiplier-of-level.ts";

describe("The loyalty multiplier of a level", () => {
  // [test:seasons/fr-011#1]
  it("is 1000, 1200, 1490, 1500 and 1500 for the levels 1, 21, 50, 51 and 60", () => {
    expect([1, 21, 50, 51, 60].map(multiplierOfLevel)).toEqual([1000, 1200, 1490, 1500, 1500]);
  });

  it("stays between 1000 and 1500, and never falls with a higher level", async () => {
    await checkProperty("Limits", { arbitrary: fc.integer({ min: 1, max: 60 }) }, (level) => {
      const permille = multiplierOfLevel(level);
      expect(Number.isInteger(permille)).toBe(true);
      expect(permille).toBeGreaterThanOrEqual(1000);
      expect(permille).toBeLessThanOrEqual(MAX_MULTIPLIER);
      expect(multiplierOfLevel(level + 1)).toBeGreaterThanOrEqual(permille);
    });
  });
});

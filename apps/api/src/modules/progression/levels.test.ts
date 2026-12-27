import { expect, it } from "vitest";

import { DEFAULT_ITEMS } from "../shop/index.ts";
import { PLATFORM_ITEMS } from "../shop/platform-items.ts";
import { DEFAULT_TRACK } from "./default-track.ts";
import { levelForXp } from "./levels.ts";

/** Adds up what each level needs, as the economy describes it, instead of using the formula. */
function* listThresholds(): Generator<[level: number, xp: number]> {
  let xp = 0;
  for (let level = 1; level <= 60; level += 1) {
    yield [level, xp];
    xp += 200 + 50 * (level - 1);
  }
}

// [test:progression/fr-008#1]
it("200 XP in one award at level 1: every level begins exactly at its threshold", () => {
  expect([levelForXp(0), levelForXp(199), levelForXp(200)]).toEqual([1, 1, 2]);
  for (const [level, xp] of listThresholds()) {
    expect(levelForXp(xp)).toBe(level);
    // Nobody is below level 1.
    expect(levelForXp(Math.max(0, xp - 1))).toBe(Math.max(1, level - 1));
  }
});

// [test:progression/fr-008-top#1]
it("97 350 XP and then 1000 more: level 60 is the last one", () => {
  expect([97_349, 97_350, 98_350, 10_000_000].map(levelForXp)).toEqual([59, 60, 60, 60]);
});

it("has an item of the platform for every fifth level in the default track", () => {
  const items = PLATFORM_ITEMS.filter(({ document }) => document.origin === "level");
  expect([...DEFAULT_TRACK]).toEqual(items.map(({ id }, index) => [5 * (index + 1), id]));
  expect([...DEFAULT_TRACK.values()]).not.toContain(DEFAULT_ITEMS.avatar);
});

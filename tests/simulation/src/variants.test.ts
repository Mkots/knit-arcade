import { describe, expect, it } from "vitest";

import type { Measured } from "./measures.ts";
import { decide, judgeChanges, judgeExploitations } from "./report.ts";
import { PLATFORM_RULES, type Rules } from "./rules.ts";
import { ALL_CHANGES, changeRules, describeChange, EXPLOITATIONS, runJob } from "./variants.ts";

const PLAIN = { multiplier: 1000, booster: 1000 };

/** What each number of the requirement decides about, with amounts that are large enough to see a fifth. */
const PROBES: Readonly<Record<string, (rules: Rules) => number>> = {
  payout: ({ payout }) => payout(100, 1000),
  "price of a continue": ({ spend }) => spend(100, 1) - 100,
  "stitches for spend": ({ stitchesOfSpend }) => stitchesOfSpend(100, PLAIN),
  "XP for spend": ({ xpOfSpend }) => xpOfSpend(100, 1000),
  "XP needed for a level": ({ xpForLevel }) => xpForLevel(30),
  "beads of a level": ({ bundleOfLevel }) => bundleOfLevel(undefined).beads,
  "stitches of quests": ({ stitchesOfQuest }) => stitchesOfQuest("hard"),
  "stitches of the calendar": ({ rewardOfDay }) => rewardOfDay(1).stitches,
  "stitches of achievements": ({ bundleOfTier }) => bundleOfTier("gold").stitches,
  "rate of the exchange": ({ beadsFor }) => beadsFor(5000),
  "mean performance": ({ skill }) => skill,
};

/** With a wish to play of regular players and a growth that both hold. */
const describeRun = (wish: number, growth: number): Measured[] => [
  { measure: "wish to play", group: "regular", season: "2027-02", value: wish },
  { measure: "growth of beads", group: "all", season: "2027-02", value: growth },
];

/** What optimizers gain with these rules when they try something on purpose. */
const compare = (rules: Rules) =>
  judgeExploitations(
    EXPLOITATIONS.map(({ name, without, tricks }) => {
      const job = {
        seed: 1,
        players: 500,
        seasons: 1,
        judgedFrom: 0,
        only: "optimizer",
      } as const;
      return {
        name,
        without: runJob({ ...job, tricks: without }, rules).gain,
        gain: runJob({ ...job, tricks }, rules).gain,
      };
    }),
    1,
  );

describe("The numbers of the economy", () => {
  it("are each changed alone, by a fifth in both directions", () => {
    const names = Object.keys(PROBES);
    expect(ALL_CHANGES.map(({ number, factor }) => `${number} ${factor}`)).toEqual(
      names.flatMap((name) => [`${name} 1.2`, `${name} 0.8`]),
    );
    for (const change of ALL_CHANGES) {
      const changed = changeRules(PLATFORM_RULES, change);
      for (const [name, probe] of Object.entries(PROBES)) {
        const factor = name === change.number ? change.factor : 1;
        const ratio = probe(changed) / probe(PLATFORM_RULES);
        expect(ratio, `${name} with ${describeChange(change)}`).toBeCloseTo(factor, 1);
      }
    }
    const harder = ALL_CHANGES.find(({ number }) => number === "XP needed for a level");
    if (harder === undefined) throw new Error("This change is missing");
    const { levelForXp, xpForLevel } = changeRules(PLATFORM_RULES, harder);
    expect([levelForXp(xpForLevel(30)), levelForXp(xpForLevel(30) - 1)]).toEqual([30, 29]);
  });

  // [test:platform-quality/fr-020#1]
  it(
    "are named when a change breaks a limit, and an exploitation that pays fails",
    { timeout: 60_000 },
    () => {
      const [higher, lower] = ALL_CHANGES;
      if (higher === undefined || lower === undefined) throw new Error("There are no changes");
      const seeds = [{ name: "a limit", value: 1, unit: "beads", limit: 1, met: true }];
      const parts = { seeds, games: [], exploitations: [] };
      const judgeBoth = (one: Measured[], other: Measured[]) =>
        judgeChanges(
          describeRun(100, 900),
          [
            { change: higher, measured: one },
            { change: lower, measured: other },
          ],
          1,
        );

      const growing = judgeBoth(describeRun(100, 1001), describeRun(100, 900));
      expect(growing).toMatchObject([
        { name: "limits broken with payout 20 percent higher", value: 1 },
        {
          name: "growth of beads, at most, with payout 20 percent higher",
          value: 1001,
          met: false,
        },
        { name: "limits broken with payout 20 percent lower", value: 0 },
      ]);
      // This limit may break, but not the wish to play.
      expect(decide({ ...parts, changes: growing })).toBe("passed");
      const broke = judgeBoth(describeRun(100, 900), describeRun(98, 900));
      expect(broke.filter(({ met }) => met === false)).toMatchObject([
        { name: "wish to play, at least, with payout 20 percent lower", value: 98, limit: 99 },
      ]);
      expect(decide({ ...parts, changes: broke })).toBe("failed");

      const today = compare(PLATFORM_RULES);
      expect(today.map(({ met }) => met)).toEqual([true, true, true]);
      expect(decide({ ...parts, changes: [], exploitations: today })).toBe("passed");
      const generous = compare({ ...PLATFORM_RULES, refill: { below: 10, upTo: 100_000 } });
      expect(generous.filter(({ met }) => met === false)).toMatchObject([
        { name: "gain by emptying the balance for the refill", profile: "optimizer", limit: 0 },
      ]);
      expect(decide({ ...parts, changes: [], exploitations: generous })).toBe("failed");
    },
  );
});

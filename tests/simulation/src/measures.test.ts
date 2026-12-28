import { describe, expect, it } from "vitest";

import { type MeasureName, MEASURES } from "./limits.ts";
import { measure, type Measured } from "./measures.ts";
import { PROFILES } from "./profiles.ts";
import { decide, judge, judgeGames, type Line } from "./report.ts";
import { PLATFORM_RULES } from "./rules.ts";
import type { SeasonOfPlayer } from "./season.ts";
import { runJob } from "./variants.ts";

type Group = Measured["group"];

/** The table of the requirement, written down a second time on purpose. */
const TABLE: readonly (readonly [MeasureName, Group, number | undefined, number | undefined])[] = [
  ["wish to play", "new", 99, undefined],
  ["wish to play", "casual", 99, undefined],
  ["wish to play", "regular", 99, undefined],
  ["wish to play", "heavy", 95, undefined],
  ["growth of beads", "all", undefined, 1000],
  ["median balance", "regular", 100, 3000],
  ["median level", "casual", 5, 12],
  ["median level", "regular", 14, 25],
  ["median level", "heavy", 25, 55],
  ["owners of an item after their first season", "regular", 80, undefined],
  ["loss through tournaments", "regular", undefined, 300],
  ["XP of the richest tenth", "all", undefined, 50],
];

const describeOne = (name: MeasureName, group: Group, value: number): Measured[] => [
  { measure: name, group, season: "2027-02", value },
];
const isMissed = ({ met }: Line): boolean => met === false;
const judgeOne = (performance: number) =>
  judgeGames([{ gameId: "meteor-rush", performance }]).filter(isMissed);
const noOthers = { games: [], changes: [], exploitations: [] };

const player: SeasonOfPlayer = {
  profile: "regular",
  wished: 10,
  played: 10,
  activeDays: 2,
  startBeads: 0,
  startStitches: 0,
  endBeads: 0,
  endStitches: 0,
  granted: 0,
  isOld: true,
  xp: 0,
  level: 1,
  itemsBought: 0,
  entries: 0,
  prizes: 0,
};

describe("A measure", () => {
  it.each(TABLE)("%s of %s has its limits", (name, group, min, max) => {
    const missedBy = (value: number) =>
      judge(describeOne(name, group, value), 1).flatMap((line) =>
        isMissed(line) ? [line.limit] : [],
      );
    const known = [min, max].filter((limit) => limit !== undefined);
    expect(known.flatMap(missedBy)).toEqual([]);
    // Without one of the two limits, no value on this side is wrong.
    expect(missedBy((min ?? 0) - 0.01)).toEqual(min === undefined ? [] : [min]);
    expect(missedBy((max ?? 1e6) + 0.01)).toEqual(max === undefined ? [] : [max]);
  });

  it("has a limit for exactly these profiles", () => {
    const names = Object.keys(MEASURES).filter((name): name is MeasureName => name in MEASURES);
    const limited = names.flatMap((name) =>
      ["all" as const, ...PROFILES].flatMap((group) =>
        judge(describeOne(name, group, 1), 1).some(({ limit }) => limit !== undefined)
          ? [`${name}, ${group}`]
          : [],
      ),
    );
    expect(limited.toSorted()).toEqual(
      TABLE.map(([name, group]) => `${name}, ${group}`).toSorted(),
    );
  });

  it("is calculated from what the players of a group did", () => {
    const players = [
      { ...player, wished: 30, startBeads: 900, endBeads: 1000, xp: 60, entries: 200, prizes: 50 },
      { ...player, played: 0, activeDays: 0, startBeads: 100, endBeads: 100, xp: 10 },
      { ...player, granted: 1500, endBeads: 1700, isOld: false, xp: 30, itemsBought: 1, level: 5 },
      { ...player, profile: "casual" as const, endBeads: 9999, itemsBought: 2 },
    ];
    const measured = measure([{ id: "2027-01", players, beads: new Map() }], 0);
    const regular = measured
      .filter(({ group }) => group === "regular")
      .map(({ measure: name, value }) => [name, value]);
    expect(Object.fromEntries(regular)).toEqual({
      "wish to play": 40,
      // 100 and 200 beads of the two who were active.
      "growth of beads": 150,
      "median balance": 1000,
      "median level": 1,
      "loss through tournaments": 150,
      // Of the 70 XP of those who had a balance at the start.
      "XP of the richest tenth": 100 * (60 / 70),
      "prizes of the luckiest tenth": 100,
      // Who came during the season has not had a whole one.
      "owners of an item after their first season": 0,
    });
  });

  it("needs players of a game who are neither lost nor perfect", () => {
    expect([...judgeOne(400), ...judgeOne(600)]).toEqual([]);
    expect(judgeOne(399)).toMatchObject([{ limit: 400 }]);
    expect(judgeOne(601)).toMatchObject([{ limit: 600 }]);
  });
});

// Takes less than a second, and much longer while all suites run at the same time.
describe("A simulation", { timeout: 30_000 }, () => {
  // [test:platform-quality/fr-019#1]
  it("shows every measure with its limit, and fails with a payout that is far too high", () => {
    const job = { seed: 1, players: 100, seasons: 1, judgedFrom: 0 };
    const { measured } = runJob(job, {
      ...PLATFORM_RULES,
      payout: (stake, performance) => 10 * PLATFORM_RULES.payout(stake, performance),
    });
    const lines = judge(measured, job.seed);
    for (const name of Object.keys(MEASURES)) {
      for (const group of ["all", ...PROFILES]) {
        const shown = lines.filter((line) => line.name.startsWith(name) && line.profile === group);
        expect(shown, `${name}, ${group}`).not.toEqual([]);
      }
    }
    for (const [name, group, min, max] of TABLE) {
      const limits = lines
        .filter((line) => line.name.startsWith(`${name},`) && line.profile === group)
        .map(({ limit }) => limit);
      expect(limits).toEqual([min, max].filter((limit) => limit !== undefined));
    }
    expect(lines.filter(isMissed).map(({ name }) => name)).toContain("growth of beads, at most");
    expect(decide({ ...noOthers, seeds: lines })).toBe("failed");
  });

  // [test:platform-quality/fr-019-seed#1]
  it("fails if one of ten seeds misses a limit, and names it", () => {
    const seeds = Array.from({ length: 10 }, (_, index) => index + 1);
    const judgeAll = (valueOf: (seed: number) => number) =>
      seeds.flatMap((seed) => judge(describeOne("wish to play", "heavy", valueOf(seed)), seed));
    expect(decide({ ...noOthers, seeds: judgeAll(() => 95) })).toBe("passed");
    const lines = judgeAll((seed) => (seed === 7 ? 94.9 : 99));
    expect(decide({ ...noOthers, seeds: lines })).toBe("failed");
    expect(lines.filter(isMissed)).toEqual([
      {
        name: "wish to play, at least",
        value: 94.9,
        unit: "percent",
        limit: 95,
        met: false,
        profile: "heavy",
        season: "2027-02",
        seed: 7,
      },
    ]);
  });
});

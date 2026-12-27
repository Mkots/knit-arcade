import type { XpSource } from "@knit-arcade/contracts";
import { checkProperty, timeLimit } from "@knit-arcade/properties";
import { array, constantFrom, nat, record } from "fast-check";
import { afterAll, beforeAll, expect, it } from "vitest";

import { startProgression, type TestProgression } from "./progression-setup.ts";
import { findBreaches } from "./properties/invariants.ts";

const SEQUENCES = 1000;
/** Players at the same time. */
const AT_ONCE = 10;
const SEASONS = ["2027-01", "2027-02"] as const;

let platform: TestProgression;
beforeAll(async () => {
  platform = await startProgression();
  await platform.moveTo("2027-02-20T12:00:00.000Z");
});
afterAll(() => platform[Symbol.asyncDispose]());

const AMOUNTS: Readonly<Record<XpSource, readonly number[]>> = {
  session: [10, 75, 200, 2500],
  active_day: [50],
  quest: [50],
  achievement_tier: [100, 250, 500],
  tournament_participation: [100],
  tournament_place: [1000, 600, 400],
};

/** Few numbers, so that many awards repeat an earlier one. */
const award = record({
  source: constantFrom<XpSource[]>(
    "session",
    "active_day",
    "quest",
    "achievement_tier",
    "tournament_participation",
    "tournament_place",
  ),
  number: nat(7),
  /** Together with the one before, instead of after it. */
  isTogether: constantFrom(true, false),
});
type Award = Parameters<Parameters<typeof award.map>[0]>[0];

/** The same for each repetition. Every cause lies before the first booster, because XP with boosters would depend on the order. */
function describeCause({ source, number }: Award) {
  const amounts = AMOUNTS[source];
  const seasonId = SEASONS[number % 2] ?? SEASONS[0];
  return {
    seasonId,
    sourceId: String(number),
    baseXp: amounts[number % amounts.length] ?? 0,
    occurredAt: new Date(`${seasonId}-1${number}T12:00:00.000Z`),
  };
}

const levelsUpTo = (xp: number): number[] =>
  Array.from({ length: 59 }, (_, index) => index + 2).filter(
    (level) => xp >= 200 * (level - 1) + 25 * (level - 1) * (level - 2),
  );

async function play(sequence: readonly Award[]): Promise<void> {
  const player = await platform.createPlayer();
  const groups: Award[][] = [];
  for (const each of sequence) {
    const last = groups.at(-1);
    if (each.isTogether && last !== undefined && last.length < 4) last.push(each);
    else groups.push([each]);
  }
  for (const group of groups) {
    // oxlint-disable-next-line no-await-in-loop
    await Promise.all(
      group.map((each) => {
        const { seasonId: _, ...cause } = describeCause(each);
        return platform.award(player, each.source, cause);
      }),
    );
  }

  const distinct = new Map(
    sequence.map((each) => [`${each.source} ${each.number}`, describeCause(each)]),
  );
  const totals = new Map<string, number>();
  for (const { seasonId, baseXp } of distinct.values()) {
    totals.set(seasonId, (totals.get(seasonId) ?? 0) + baseXp);
  }
  const { seasons, rewards, items, boosters, balances } = await platform.readPlayer(player);
  expect(Object.fromEntries(Object.entries(seasons).map(([id, { xp }]) => [id, xp]))).toEqual(
    Object.fromEntries(totals),
  );
  const expected = SEASONS.flatMap((id) =>
    levelsUpTo(totals.get(id) ?? 0).map((level) => ({ id, level })),
  );
  expect(rewards.map((reward) => reward.replace(" compensated", ""))).toEqual(
    expected.map(({ id, level }) => `${id} ${level}`),
  );
  const withItem = expected.filter(({ level }) => level % 5 === 0);
  expect(boosters).toHaveLength(withItem.length);
  expect(items).toHaveLength(new Set(withItem.map(({ level }) => level)).size);
  expect(balances).toEqual({
    beads: 1000 + 50 * expected.length,
    stitches: 500 * (withItem.length - items.length),
  });
  expect(await findBreaches(platform.database, [player])).toEqual([]);
}

// [test:progression/sc-002#1]
it(
  `${SEQUENCES} generated sequences of awards end with the sum of the distinct ones and one reward for each level`,
  { timeout: timeLimit(1_800_000) },
  async () => {
    const sequence = array(award, { minLength: 1, maxLength: 30, size: "max" });
    const arbitrary = array(sequence, { minLength: AT_ONCE, maxLength: AT_ONCE });
    const options = {
      arbitrary,
      cases: SEQUENCES / AT_ONCE,
      sequences: AT_ONCE,
      instant: platform.clock(),
    };
    await expect(
      checkProperty("awards add up", options, async (sequences) => {
        await Promise.all(sequences.map(play));
      }),
    ).resolves.toBeUndefined();
  },
);

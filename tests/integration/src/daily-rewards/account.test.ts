import { rewardsParticipant } from "@knit-arcade/api/daily-rewards";
import { afterAll, beforeAll, expect, it } from "vitest";

import { LEVEL_ITEM, startRewards, type TestRewards } from "./setup.ts";

let platform: TestRewards;
beforeAll(async () => {
  platform = await startRewards();
});
afterAll(() => platform[Symbol.asyncDispose]());

const EMPTY = { calendar: [], bundles: [], boosters: [] };

const at = (instant: string) => ({ occurredAt: instant, grantedAt: instant });

const exportRewards = (player: string): Promise<unknown> =>
  platform.run((tx) => Promise.resolve(rewardsParticipant.exportAccount?.(tx, player)));

/** A player with a claimed day, a day that was bought back, and the bundle of a level. */
async function createCollector(): Promise<string> {
  const player = await platform.registerAt("2027-01-06T10:00:00.000Z", 1000);
  platform.moveTo("2027-01-07T10:00:00.000Z");
  await platform.receive("claim", player, "2027-01-07");
  platform.clock.moveBy(60_000);
  await platform.receive("buy-back", player, "2027-01-06");
  platform.clock.moveBy(60_000);
  const settings = { source: "level", sourceKey: "level:2027-01:2" } as const;
  await platform.grant(player, { beads: 50, items: [LEVEL_ITEM] }, settings);
  return player;
}

// [test:daily-rewards/fr-019#1]
it("exports the days, the bundles and the boosters", async () => {
  const player = await createCollector();
  const bundle = { beads: 0, stitches: 0, boosters: [], items: [] };
  expect(await exportRewards(player)).toEqual({
    calendar: [
      {
        day: "2027-01-06",
        way: "bought_back",
        priceInStitches: 128,
        receivedAt: "2027-01-07T10:01:00.000Z",
      },
      {
        day: "2027-01-07",
        way: "claimed",
        priceInStitches: null,
        receivedAt: "2027-01-07T10:00:00.000Z",
      },
    ],
    bundles: [
      {
        ...bundle,
        source: "calendar",
        stitches: 68,
        boosters: ["xp"],
        ...at("2027-01-07T10:00:00.000Z"),
      },
      { ...bundle, source: "calendar", stitches: 64, ...at("2027-01-07T10:01:00.000Z") },
      {
        ...bundle,
        source: "level",
        beads: 50,
        items: [{ itemId: LEVEL_ITEM, outcome: "granted", stitches: 0 }],
        ...at("2027-01-07T10:02:00.000Z"),
      },
    ],
    boosters: [
      { kind: "xp", startsAt: "2027-01-07T10:00:00.000Z", endsAt: "2027-01-08T10:00:00.000Z" },
    ],
  });
});

// [test:daily-rewards/fr-020#1]
it("keeps nothing of a deleted account, and everything of others", async () => {
  const [player, other] = [await createCollector(), await createCollector()];
  const kept = await exportRewards(other);
  await platform.run((tx) => rewardsParticipant.closeAccount(tx, player));
  expect(await exportRewards(player)).toEqual(EMPTY);
  expect(await exportRewards(other)).toEqual(kept);
});

// [test:daily-rewards/fr-020-late#1]
it("grants nothing to an account that was deleted meanwhile, and lets the caller go on", async () => {
  const player = await createCollector();
  await platform.run(async (tx) => {
    await rewardsParticipant.closeAccount(tx, player);
    await platform.wallet.walletParticipant.closeAccount(tx, player);
    await tx
      .updateTable("platform.account")
      .set({
        closed_at: platform.clock(),
        email: null,
        email_key: null,
        nickname: null,
        nickname_key: null,
        password_hash: null,
        registered_at: null,
      })
      .where("id", "=", player)
      .execute();
  });
  const ledger = await platform.readLedger(player);
  const settings = { sourceKey: "quest:late" };
  const bundle = { stitches: 30, boosters: ["xp"] } as const;
  expect(await platform.grant(player, bundle, settings)).toEqual({ status: "nothing_granted" });
  expect(await exportRewards(player)).toEqual(EMPTY);
  expect(await platform.readLedger(player)).toEqual(ledger);
});

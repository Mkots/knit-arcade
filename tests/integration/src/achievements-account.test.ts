import { achievementsParticipant } from "@knit-arcade/api/achievements";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

import { startAchievements, type TestAchievements } from "./achievements-fixtures.ts";

let platform: TestAchievements;
beforeAll(async () => {
  platform = await startAchievements();
});
beforeEach(() => platform.clear());
afterAll(() => platform[Symbol.asyncDispose]());

const exportData = (player: string) =>
  platform.run((tx) => achievementsParticipant.exportAccount?.(tx, player) ?? Promise.resolve());

/** What the module of accounts does with the participant and its own row. */
const close = (player: string): Promise<void> =>
  platform.run(async (tx) => {
    await platform.accounts.lockAccount(tx, player);
    await achievementsParticipant.closeAccount(tx, player);
    await platform.eraseAccount(tx, player);
  });

// [test:achievements/fr-018#1]
it("Export and deletion of the account include achievements", async () => {
  await platform.add();
  await platform.add({ title: { en: "Regular" }, metric: "active_days", sortOrder: 20 });
  const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
  await platform.settle(player);
  await platform.settle(player);
  await platform.settle(other);
  await platform.untilDelivered();
  const at = platform.clock().toISOString();
  const unlocked = { period: "permanent", unlockedAt: at };
  expect(await exportData(player)).toEqual({
    progress: [
      { achievement: "Night Owl", period: "permanent", value: 2 },
      { achievement: "Regular", period: "permanent", value: 1 },
    ],
    tiers: [
      { ...unlocked, achievement: "Night Owl", tier: "bronze" },
      { ...unlocked, achievement: "Night Owl", tier: "silver" },
      { ...unlocked, achievement: "Regular", tier: "bronze" },
    ],
  });

  await close(player);
  expect(await exportData(player)).toEqual({ progress: [], tiers: [] });
  const marks = await platform.database
    .selectFrom("platform.achievement_mark")
    .select("account_id")
    .execute();
  expect(marks).toEqual([{ account_id: other }]);
  expect(await platform.readTiers(other)).toHaveLength(2);
});

// [test:achievements/fr-018-late#1]
it("The account is deleted before its place in a tournament is processed", async () => {
  await platform.add({ title: { en: "Contender" }, metric: "tournaments_entered" });
  const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
  await platform.outbox.stop();
  platform.clock.moveBy(60_000);
  await platform.finalize([player, other]);
  await close(player);
  platform.outbox.start();
  await platform.untilDelivered();
  expect(await platform.readValues(player)).toEqual({});
  expect(await platform.readTiers(player)).toEqual([]);
  // Nobody else waits for this account.
  expect(await platform.readTiers(other)).toEqual(["Contender permanent bronze"]);
});

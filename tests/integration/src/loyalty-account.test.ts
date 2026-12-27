import { loyaltyParticipant } from "@knit-arcade/api/loyalty";
import { afterAll, beforeAll, expect, it } from "vitest";

import { startLoyalty, type TestLoyalty } from "./loyalty-fixture.ts";

let platform: TestLoyalty;
beforeAll(async () => {
  platform = await startLoyalty();
});
afterAll(() => platform[Symbol.asyncDispose]());

const readExport = (player: string) =>
  platform.run((tx) => loyaltyParticipant.exportAccount?.(tx, player) ?? Promise.resolve([]));

// [test:loyalty/fr-019#1]
it("exports all grants, removes them with the account, and creates none later", async () => {
  await platform.startAt("2027-01-15T12:00:00.000Z");
  const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
  await platform.moveTo("2027-02-01T00:05:00.000Z");
  for (const each of [player, other]) {
    for (let count = 0; count < 24; count += 1) await platform.settle(each, { spend: 100 });
  }
  const exported = await readExport(player);
  // More than one page of the list.
  expect(exported).toHaveLength(25);
  expect(exported).toContainEqual({
    id: expect.any(String),
    cause: "active_day",
    causeId: "2027-02-01",
    referenceId: expect.any(String),
    seasonId: "2027-02",
    decidedAt: "2027-02-01T00:05:00.000Z",
    base: 50,
    multiplier: 1000,
    booster: 1000,
    amount: 50,
    provisional: true,
    correction: null,
    createdAt: "2027-02-01T00:05:00.000Z",
  });
  expect(JSON.stringify(exported)).not.toContain(player);

  await platform.close(player);
  expect(await platform.readGrants(player)).toEqual([]);
  const ledger = await platform.readLedger(player);

  platform.loyalty.start();
  await platform.run((tx) => platform.finalizeIn(tx, "2027-01", [{ accountId: other, level: 11 }]));
  await platform.finalizeTournament({ [player]: 100, [other]: 100 });
  await expect.poll(() => platform.readGrants(other)).toHaveLength(26);
  await expect
    .poll(async () => (await platform.readGrants(other)).some(({ provisional }) => provisional))
    .toBe(false);
  expect(await platform.readGrants(player)).toEqual([]);
  expect(await platform.readLedger(player)).toEqual(ledger);
});

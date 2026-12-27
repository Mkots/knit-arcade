import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

import { startLoyalty, type TestLoyalty } from "./loyalty-fixture.ts";

let platform: TestLoyalty;
beforeAll(async () => {
  platform = await startLoyalty();
});
afterAll(() => platform[Symbol.asyncDispose]());
beforeEach(() => platform.startAt("2027-01-15T12:00:00.000Z"));

const WITHIN_A_MINUTE = { timeout: 60_000 };

/** Moves to February, in which these players have the multipliers of their levels in January. */
async function startFebruary(levels: Readonly<Record<string, number>>): Promise<void> {
  await platform.moveTo("2027-02-10T12:00:00.000Z");
  const results = Object.entries(levels).map(([accountId, level]) => ({ accountId, level }));
  await platform.run((tx) => platform.finalizeIn(tx, "2027-01", results));
}

const untilGranted = (player: string, amount: number) =>
  expect
    .poll(
      async () => (await platform.readGrants(player)).map((grant) => grant.amount),
      WITHIN_A_MINUTE,
    )
    .toEqual([amount]);

// [test:loyalty/fr-006#1]
it("grants the entry times the multiplier of the season of the last instant, without a booster", async () => {
  const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
  await startFebruary({ [player]: 21 });
  await platform.giveBooster(player);
  // It ends with the month, and is finalized in the next one.
  await platform.moveTo("2027-03-01T00:02:00.000Z");
  const endedAt = new Date("2027-03-01T00:00:00.000Z");
  const { tournamentId } = await platform.finalizeTournament(
    { [player]: 100, [other]: 100 },
    endedAt,
  );
  await untilGranted(player, 120);
  await untilGranted(other, 100);
  expect(await platform.selectGrants(player).executeTakeFirst()).toMatchObject({
    cause: "tournament_entry",
    reference_id: tournamentId,
    season_id: "2027-02",
    decided_at: new Date("2027-02-28T23:59:59.999Z"),
    multiplier: 1200,
    booster: 1000,
    provisional: false,
  });
  expect(await platform.readPostings(player)).toEqual([["loyalty_tournament", 120]]);
});

it("does not count a loyalty booster that is active at the last instant", async () => {
  const player = await platform.createPlayer();
  await platform.giveBooster(player);
  platform.clock.moveBy(3_600_000);
  await platform.finalizeTournament({ [player]: 100 });
  await untilGranted(player, 100);
  expect(await platform.readGrants(player)).toMatchObject([{ booster: 1000 }]);
});

// [test:loyalty/fr-006-idle#1]
it("grants the entry of a participant without an attempt, also of a blocked one", async () => {
  const [idle, blocked] = [await platform.createPlayer(), await platform.createPlayer()];
  await platform.block(blocked);
  // The report has nobody with a place.
  const { ranked } = await platform.finalizeTournament({ [idle]: 100, [blocked]: 50 });
  expect(ranked).toEqual([]);
  await untilGranted(idle, 100);
  await untilGranted(blocked, 50);
});

// [test:loyalty/fr-006-deleted#1]
it("grants nothing to an account that was deleted meanwhile, and everything to the others", async () => {
  const [first, deleted, last] = [
    await platform.createPlayer(),
    await platform.createPlayer(),
    await platform.createPlayer(),
  ];
  await platform.close(deleted);
  await platform.finalizeTournament({ [first]: 100, [deleted]: 100, [last]: 100 });
  await untilGranted(first, 100);
  await untilGranted(last, 100);
  // Its delivery is done as well, and not repeated for ever.
  await expect
    .poll(async () => {
      const open = await platform.database
        .selectFrom("platform.outbox_delivery")
        .select("event_id")
        .where("consumed_at", "is", null)
        .execute();
      return open.length;
    }, WITHIN_A_MINUTE)
    .toBe(0);
  expect(await platform.readGrants(deleted)).toEqual([]);
  expect(await platform.readPostings(deleted)).toEqual([]);
  expect(platform.logs()).not.toContain("a delivery failed");
});

// [test:loyalty/fr-007-event#1]
it("grants each entry once if the report is delivered twice at the same time", async () => {
  const players = [await platform.createPlayer(), await platform.createPlayer()];
  const entries = Object.fromEntries(players.map((player) => [player, 100]));
  const tournament = await platform.finalizeTournament(entries);
  const consumer = platform.loyalty.consumers.find(({ name }) => name === "loyalty.tournament");
  const event = {
    id: crypto.randomUUID(),
    name: "tournament.finalized",
    version: 1,
    occurredAt: new Date(platform.clock().getTime() - 1),
    accountId: null,
    payload: tournament,
  };
  // Beside the delivery of the outbox, which may be running.
  await Promise.all(
    [...players, ...players].map((player) =>
      platform.run(async (tx) => consumer?.handle(tx, event, player)),
    ),
  );
  for (const player of players) {
    await untilGranted(player, 100);
    expect(await platform.readPostings(player)).toEqual([["loyalty_tournament", 100]]);
    expect((await platform.balances(player)).stitches).toBe(100);
  }
});

import { randomUUID } from "node:crypto";

import { hasPendingEvents } from "@knit-arcade/api/outbox";
import type { TournamentFinalized } from "@knit-arcade/contracts";
import { afterAll, beforeAll, expect, it } from "vitest";

import { startProgression, type TestProgression } from "./progression-setup.ts";

let platform: TestProgression;
beforeAll(async () => {
  platform = await startProgression();
  platform.outbox.start();
});
afterAll(() => platform[Symbol.asyncDispose]());

const createPlayers = (count: number) =>
  Promise.all(Array.from({ length: count }, () => platform.createPlayer()));

/** Reports a finalized tournament as its module will do, with places in the order of the players. */
async function finalizeTournament(
  players: readonly string[],
  occurredAt = platform.clock(),
): Promise<void> {
  const payload: TournamentFinalized = {
    tournamentId: randomUUID(),
    name: { en: "Winter Cup" },
    games: ["meteor-rush"],
    endedAt: new Date(occurredAt.getTime() + 1).toISOString(),
    participants: players.length,
    ranked: players.map((accountId, index) => ({
      accountId,
      place: index + 1,
      score: 900 - index,
    })),
    entries: players.map((accountId) => ({ accountId, entryId: randomUUID(), amount: 100 })),
  };
  const event = { name: "tournament.finalized", version: 1, occurredAt, accountId: null, payload };
  await platform.run((tx) => platform.outbox.publish(tx, event));
  platform.outbox.wake();
}

const untilDelivered = () =>
  expect
    .poll(
      () => platform.run((tx) => hasPendingEvents(tx, { occurredBefore: new Date("2100-01-01") })),
      { timeout: 20_000 },
    )
    .toBe(false);

const readSeasons = async (players: readonly string[]) =>
  Promise.all(players.map(async (player) => (await platform.readPlayer(player)).seasons));

// [test:progression/fr-005#1]
it("The first four of a tournament get 1100, 700, 500 and 100 XP", async () => {
  const players = await createPlayers(4);
  await finalizeTournament(players);
  await untilDelivered();
  const seasons = await readSeasons(players);
  expect(seasons.map((each) => each["2027-01"]?.xp)).toEqual([1100, 700, 500, 100]);
});

// [test:progression/fr-005-interrupted#1]
it("The awards of a tournament are interrupted after half of the players", async () => {
  const players = await createPlayers(6);
  // The rewards of levels fail, so the first three get nothing, and the others everything.
  platform.failBundles(true);
  await finalizeTournament(players);
  await expect
    .poll(async () => (await readSeasons(players)).map((each) => each["2027-01"]?.xp))
    .toEqual([undefined, undefined, undefined, 100, 100, 100]);
  await expect.poll(() => platform.logs()).toContain("a delivery failed");
  await platform.outbox.stop();
  platform.failBundles(false);
  platform.clock.moveBy(60_000);
  platform.outbox.start();
  await untilDelivered();
  const seasons = await readSeasons(players);
  expect(seasons.map((each) => each["2027-01"]?.xp)).toEqual([1100, 700, 500, 100, 100, 100]);
});

// [test:progression/fr-007-tournament#1]
it("A tournament that ends at 00:00 on 1 February", async () => {
  const players = await createPlayers(1);
  await platform.moveTo("2027-02-01T00:15:00.000Z");
  await finalizeTournament(players, new Date("2027-01-31T23:59:59.999Z"));
  await untilDelivered();
  expect(await readSeasons(players)).toEqual([{ "2027-01": { xp: 1100, level: 5 } }]);
});

import { applyShippedDefinitions } from "@knit-arcade/api/administration";
import type { createProgression } from "@knit-arcade/api/progression";
import { createItemKind } from "@knit-arcade/api/shop";
import type { SessionProgress } from "@knit-arcade/contracts";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

import { startSessions, type TestSessions } from "./game-sessions/fixture.ts";
import { createModules } from "./progression-setup.ts";

let platform: TestSessions;
let progression: ReturnType<typeof createProgression>;
let day = 4;
beforeAll(async () => {
  platform = await startSessions({
    createParticipant: (neighbours) => {
      ({ progression } = createModules(neighbours));
      return progression.settlementParticipant;
    },
  });
  const { database, clock, logger } = platform;
  await applyShippedDefinitions({ database, clock, logger }, [createItemKind({ clock, logger })]);
});
beforeEach(() => {
  day += 1;
  platform.clock.moveTo(new Date(`2027-01-${String(day).padStart(2, "0")}T12:00:00.000Z`));
});
afterAll(() => platform[Symbol.asyncDispose]());

/** What the settlement of a session stored about its XP. */
async function readProgress(player: string, id: string): Promise<SessionProgress | null> {
  const { effects } = await platform.readSession(player, id);
  return effects?.progression ?? null;
}

const readSeasons = async (player: string): Promise<Record<string, number>> => {
  const rows = await platform.database
    .selectFrom("platform.season_progress")
    .select(["season_id", "xp"])
    .where("account_id", "=", player)
    .execute();
  return Object.fromEntries(rows.map(({ season_id: id, xp }) => [id, xp]));
};

/** Awards XP for something that is no session. */
const award = (player: string, sourceId: string, baseXp: 500 | 1000) =>
  platform.run((tx) =>
    progression.awardXp(tx, {
      accountId: player,
      source: baseXp === 500 ? "achievement_tier" : "tournament_place",
      sourceId,
      baseXp,
      occurredAt: platform.clock(),
    }),
  );

const play = async (player: string, change: object = {}) => {
  const { session } = await platform.start(player, change);
  const server = platform.createServer(session.id);
  await server.start();
  return { id: session.id, server };
};

/** Plays with a stake of 50 and one applied continue. */
async function playWithContinue(player: string) {
  const { id, server } = await play(player);
  await server.askForOffer(1);
  expect((await platform.buyContinue(player, id, 1)).status).toBeLessThan(300);
  await server.lease({ continuesApplied: 1 });
  return { id, settle: () => server.result({ continuesApplied: 1 }) };
}

// [test:progression/fr-001#1]
it("A session with a spend of 75 and a booster gives 112 XP, and without one 75", async () => {
  const player = await platform.createPlayer();
  const plain = await playWithContinue(player);
  await plain.settle();
  expect(await readProgress(player, plain.id)).toEqual({
    xp: 75,
    boosted: false,
    activeDayXp: 50,
    levels: [],
  });

  // Level 5 has a booster for 24 hours.
  await award(player, "first", 1000);
  platform.clock.moveBy(24 * 3600 * 1000 - 1);
  const boosted = await playWithContinue(player);
  // It ends before the settlement.
  platform.clock.moveBy(1000);
  await boosted.settle();
  expect(await readProgress(player, boosted.id)).toMatchObject({ xp: 112, boosted: true });
  const later = await playWithContinue(player);
  await later.settle();
  expect(await readProgress(player, later.id)).toMatchObject({ xp: 75, boosted: false });
});

// [test:progression/fr-001-open#1]
it("A level grants a booster while a session charged before is open", async () => {
  const player = await platform.createPlayer();
  const { id, server } = await play(player, { stake: 100 });
  platform.clock.moveBy(1);
  await award(player, "first", 1000);
  await award(player, "second", 500);
  platform.clock.moveBy(1000);
  await server.result();
  expect(await readProgress(player, id)).toMatchObject({ xp: 100, boosted: false });
});

// [test:progression/fr-002#1]
it("The first settled session of a day gives 50 XP more, and the second one does not", async () => {
  const player = await platform.createPlayer();
  const first = await play(player);
  await first.server.result();
  platform.clock.moveBy(1000);
  const second = await play(player);
  await second.server.result();
  expect(await readProgress(player, first.id)).toMatchObject({ xp: 50, activeDayXp: 50 });
  expect(await readProgress(player, second.id)).toMatchObject({ xp: 50, activeDayXp: 0 });
  platform.clock.moveTo(new Date(platform.clock().getTime() + 12 * 3600 * 1000));
  const nextDay = await play(player);
  await nextDay.server.result();
  expect(await readProgress(player, nextDay.id)).toMatchObject({ activeDayXp: 50 });
  expect(await readSeasons(player)).toEqual({ "2027-01": 250 });
});

// [test:progression/fr-002-refund#1]
it("The first session of a day is refunded and the second one settled", async () => {
  const player = await platform.createPlayer();
  const refunded = await play(player);
  await refunded.server.failure();
  expect((await platform.readSession(player, refunded.id)).state).toBe("refunded");
  expect(await readSeasons(player)).toEqual({});
  const settled = await play(player);
  await settled.server.result();
  expect(await readProgress(player, settled.id)).toMatchObject({ xp: 50, activeDayXp: 50 });
  expect(await readSeasons(player)).toEqual({ "2027-01": 100 });
});

it("A settlement names the level with its reward, and grants it", async () => {
  const player = await platform.createPlayer();
  await award(player, "first", 1000);
  const { id, server } = await play(player, { stake: 50 });
  await server.result();
  // 1000 XP are level 4, and level 5 begins at 1100.
  expect(await readProgress(player, id)).toEqual({
    xp: 50,
    boosted: false,
    activeDayXp: 50,
    levels: [
      {
        level: 5,
        beads: 50,
        booster: true,
        item: { name: { en: "Bobbin Hedgehog" }, compensated: false },
      },
    ],
  });
});

// [test:progression/fr-007#1]
it("A session charged at 23:59:59.999 on 31 January and settled at 00:10 on 1 February", async () => {
  const player = await platform.createPlayer();
  platform.clock.moveTo(new Date("2027-01-31T23:59:59.999Z"));
  const { id, server } = await play(player);
  for (let minute = 0; minute < 10; minute += 1) {
    platform.clock.moveBy(60_000);
    // Without a sign of life, the session would be refunded.
    // oxlint-disable-next-line no-await-in-loop
    await server.lease();
  }
  await server.result();
  expect(await readProgress(player, id)).toMatchObject({ xp: 50, activeDayXp: 50 });
  expect(await readSeasons(player)).toEqual({ "2027-01": 100 });
  const days = await platform.database
    .selectFrom("platform.xp_award")
    .select("source_id")
    .where("account_id", "=", player)
    .where("source", "=", "active_day")
    .execute();
  expect(days).toEqual([{ source_id: "2027-01-31" }]);
});

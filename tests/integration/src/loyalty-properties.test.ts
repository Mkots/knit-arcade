import { randomUUID } from "node:crypto";

import { checkProperty, timeLimit } from "@knit-arcade/properties";
import {
  array,
  boolean,
  constant,
  constantFrom,
  integer,
  nat,
  oneof,
  record,
  tuple,
} from "fast-check";
import { afterAll, beforeAll, expect, it } from "vitest";

import { startLoyalty, type TestLoyalty } from "./loyalty-fixture.ts";
import { findBreaches } from "./properties/invariants.ts";

const PLAYERS = 20;
const DAYS = 10;
const EVENTS_PER_DAY = 5;
const MINUTE_MS = 60_000;

let platform: TestLoyalty;
beforeAll(async () => {
  platform = await startLoyalty();
});
afterAll(() => platform[Symbol.asyncDispose]());

/** What the specification says, in integers of any size. */
const formula = (base: number, multiplier: number, booster: number): number =>
  Number((BigInt(base) * BigInt(multiplier) * BigInt(booster)) / 1_000_000n);
const multiplierOf = (level: number): number => 1000 + 10 * (Math.min(level, 51) - 1);

const sumOf = async (player: string): Promise<number> =>
  (await platform.readPostings(player)).reduce((sum, [, amount]) => sum + amount, 0);

const event = oneof(
  {
    weight: 5,
    arbitrary: record({
      name: constant("settle"),
      stake: constantFrom(10, 20, 50, 100),
      performance: nat(1000),
      bought: nat(1),
      applied: nat(1),
    }),
  },
  { weight: 2, arbitrary: record({ name: constant("refund"), stake: constantFrom(10, 20) }) },
  { weight: 2, arbitrary: record({ name: constant("repeat") }) },
  {
    weight: 1,
    arbitrary: record({ name: constant("enter"), amount: integer({ min: 10, max: 200 }) }),
  },
);
type Event = Parameters<Parameters<typeof event.map>[0]>[0];

const exactly = (count: number) => ({ minLength: count, maxLength: count, size: "max" }) as const;
const day = array(tuple(boolean(), array(event, exactly(EVENTS_PER_DAY))), exactly(PLAYERS));
const month = record({
  levels: array(integer({ min: 1, max: 60 }), exactly(PLAYERS)),
  days: array(day, exactly(DAYS)),
});

interface Expected {
  readonly id: string;
  readonly multiplier: number;
  stitches: number;
  boostedUntil: number;
  readonly days: Set<string>;
  /** Sends the last result again. */
  repeat: () => Promise<unknown>;
}

const counts = new Map<string, number>();

async function carryOut(expected: Expected, each: Event): Promise<void> {
  const { id: player, multiplier, days } = expected;
  counts.set(each.name, (counts.get(each.name) ?? 0) + 1);
  if (each.name === "repeat") {
    await expected.repeat();
    return;
  }
  if (each.name === "enter") {
    // Announced twice, as two events.
    const tournament = await platform.finalizeTournament({ [player]: each.amount });
    await platform.run((tx) =>
      platform.outbox.publish(tx, {
        name: "tournament.finalized",
        version: 1,
        occurredAt: new Date(platform.clock().getTime() - 1),
        accountId: null,
        payload: tournament,
      }),
    );
    expected.stitches += formula(each.amount, multiplier, 1000);
    return;
  }
  const { id, server } = await platform.begin(player, { stake: each.stake });
  if (each.name === "refund") {
    await server.failure();
    expected.repeat = () => server.result();
    return;
  }
  const { stake, performance, bought, applied } = each;
  if (bought > 0) {
    await server.askForOffer(1);
    await platform.buyContinue(player, id, 1);
  }
  const continuesApplied = Math.min(bought, applied);
  const resultId = randomUUID();
  const send = () => server.result({ performance, continuesApplied }, resultId);
  expect((await send()).status).toBe(200);
  expected.repeat = send;
  const isBoosted = platform.clock().getTime() < expected.boostedUntil;
  const spend = stake + (continuesApplied * stake) / 2;
  expected.stitches += formula(spend, multiplier, isBoosted ? 1500 : 1000);
  const today = platform.clock().toISOString().slice(0, 10);
  if (!days.has(today)) expected.stitches += formula(50, multiplier, 1000);
  days.add(today);
}

// [test:loyalty/sc-001#1]
it(
  `equals the formula after ${PLAYERS * DAYS * EVENTS_PER_DAY} random events of ${PLAYERS} players`,
  async () => {
    await checkProperty(
      "Stitches by the formula",
      { arbitrary: month, cases: 1, sequences: PLAYERS },
      async (value) => {
        await platform.startAt("2027-01-15T12:00:00.000Z");
        const players: Expected[] = [];
        for (const level of value.levels) {
          const id = await platform.createPlayerWith(100_000);
          players.push({
            id,
            multiplier: multiplierOf(level),
            stitches: 0,
            boostedUntil: 0,
            days: new Set(),
            repeat: () => Promise.resolve(),
          });
        }
        await platform.moveTo("2027-02-01T10:00:00.000Z");
        const results = players.map(({ id }, index) => ({
          accountId: id,
          level: value.levels[index] ?? 1,
        }));
        await platform.run((tx) => platform.finalizeIn(tx, "2027-01", results));

        for (const actions of value.days) {
          await Promise.all(
            players.map(async (expected, index) => {
              const [hasBooster, events] = actions[index] ?? [false, []];
              if (hasBooster) {
                await platform.giveBooster(expected.id);
                const start = Math.max(platform.clock().getTime(), expected.boostedUntil);
                expected.boostedUntil = start + 24 * 60 * MINUTE_MS;
              }
              for (const each of events) await carryOut(expected, each);
            }),
          );
          // Sometimes a booster still lasts on the next day.
          platform.clock.moveBy(23 * 60 * MINUTE_MS);
        }
        for (const { id, stitches } of players) {
          await expect.poll(() => sumOf(id), { timeout: 30_000 }).toBe(stitches);
        }
        // Also after everything that was announced a second time.
        await expect
          .poll(
            async () => {
              platform.outbox.wake();
              const open = await platform.database
                .selectFrom("platform.outbox_delivery")
                .select("event_id")
                .where("consumed_at", "is", null)
                .execute();
              return open.length;
            },
            { timeout: 30_000 },
          )
          .toBe(0);
        for (const { id, stitches } of players) expect(await sumOf(id)).toBe(stitches);
        const ids = players.map(({ id }) => id);
        expect(await findBreaches(platform.database, ids, { sessions: "stand-ins" })).toEqual([]);
      },
    );
    // Otherwise the events would say less than they seem to.
    for (const name of ["settle", "refund", "repeat", "enter"]) {
      expect(counts.get(name) ?? 0).toBeGreaterThan(0);
    }
  },
  timeLimit(180_000),
);

const SESSIONS = 200;
const PAIRS = 20;
const session = record({
  spend: constantFrom(10, 15, 20, 30, 50, 75, 100, 125, 150, 200),
  /** Since the start of the season. */
  minute: nat(180),
});
const pair = record({
  level: integer({ min: 1, max: 60 }),
  /** When the booster starts, or none. */
  boosterAt: oneof(constant(undefined), nat(180)),
  sessions: array(session, exactly(SESSIONS / PAIRS)),
});

// [test:loyalty/sc-002#1]
it(
  `gives the same for ${SESSIONS} sessions settled before and after the finalization`,
  async () => {
    const arbitrary = array(pair, exactly(PAIRS));
    await checkProperty(
      "Order of the finalization",
      { arbitrary, cases: 1, sequences: PAIRS },
      async (pairs) => {
        await platform.startAt("2027-01-15T12:00:00.000Z");
        const start = Date.parse("2027-02-01T00:00:00.000Z");
        const twins: { early: string; late: string; index: number }[] = [];
        for (const index of pairs.keys()) {
          twins.push({
            index,
            early: await platform.createPlayer(),
            late: await platform.createPlayer(),
          });
        }
        for (const { early, late, index } of twins) {
          const boosterAt = pairs[index]?.boosterAt;
          if (boosterAt === undefined) continue;
          platform.clock.moveTo(new Date(start + boosterAt * MINUTE_MS));
          await platform.giveBooster(early);
          await platform.giveBooster(late);
        }
        await platform.moveTo("2027-02-01T03:01:00.000Z");
        const settleAll = (side: "early" | "late") =>
          Promise.all(
            twins.map(async (twin) => {
              for (const { spend, minute } of pairs[twin.index]?.sessions ?? []) {
                const chargedAt = new Date(start + minute * MINUTE_MS);
                const answer = await platform.settle(twin[side], { spend, chargedAt });
                expect(answer).toMatchObject({ provisional: side === "early" });
              }
            }),
          );

        await settleAll("early");
        platform.loyalty.start();
        const results = twins.flatMap(({ early, late, index }) =>
          [early, late].map((accountId) => ({ accountId, level: pairs[index]?.level ?? 1 })),
        );
        await platform.run((tx) => platform.finalizeIn(tx, "2027-01", results));
        platform.outbox.wake();
        await settleAll("late");
        await expect
          .poll(
            () =>
              platform.database
                .selectFrom("platform.loyalty_correction_run")
                .select("season_id")
                .where("completed_at", "is not", null)
                .execute(),
            { timeout: 60_000 },
          )
          .toHaveLength(1);
        await platform.loyalty.stop();

        for (const { early, late, index } of twins) {
          const { level = 1, boosterAt = Infinity, sessions = [] } = pairs[index] ?? {};
          const multiplier = multiplierOf(level);
          const total = sessions.reduce(
            (sum, { spend, minute }) =>
              sum + formula(spend, multiplier, minute >= boosterAt ? 1500 : 1000),
            formula(50, multiplier, 1000),
          );
          expect([await sumOf(early), await sumOf(late)]).toEqual([total, total]);
        }
        const ids = twins.flatMap(({ early, late }) => [early, late]);
        expect(await findBreaches(platform.database, ids, { sessions: "stand-ins" })).toEqual([]);
      },
    );
  },
  timeLimit(180_000),
);

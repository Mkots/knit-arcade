import { checkProperty, timeLimit } from "@knit-arcade/properties";
import { array, constant, constantFrom, integer, nat, oneof, record } from "fast-check";
import { afterAll, beforeAll, expect, it } from "vitest";

import { SECOND } from "./game-sessions/fixture.ts";
import { findBreaches } from "./properties/invariants.ts";
import { HOUR, startTournaments, type TestTournaments } from "./tournament-fixtures.ts";

const SEQUENCES = 40;
const MAX_OPERATIONS = 50;
const PLAYERS = 6;

let platform: TestTournaments;
beforeAll(async () => {
  platform = await startTournaments();
});
afterAll(() => platform[Symbol.asyncDispose]());

const player = nat(PLAYERS - 1);
const operation = oneof(
  { weight: 6, arbitrary: record({ name: constantFrom("enter", "enter twice"), player }) },
  {
    weight: 8,
    arbitrary: record({
      name: constant("play"),
      player,
      performance: constantFrom(0, 250, 500, 1000),
    }),
  },
  { weight: 3, arbitrary: record({ name: constantFrom("begin", "refund", "settle"), player }) },
  { weight: 1, arbitrary: record({ name: constantFrom("block", "delete"), player }) },
  {
    weight: 2,
    arbitrary: record({ name: constant("wait"), minutes: integer({ min: 1, max: 9 }) }),
  },
  {
    weight: 1,
    arbitrary: record({ name: constant("wait"), minutes: integer({ min: 10, max: 70 }) }),
  },
  { weight: 1, arbitrary: record({ name: constantFrom("close", "close twice", "cancel") }) },
);
type Operation = Parameters<Parameters<typeof operation.map>[0]>[0];

type Begun = Awaited<ReturnType<TestTournaments["begin"]>>;

interface Course {
  readonly id: string;
  readonly players: readonly string[];
  /** The attempts that are open, by their player. */
  readonly open: Map<string, Begun>;
  /** Those who were blocked or deleted, which happens once. */
  readonly gone: Set<string>;
}

const ignoreRefusal = (): undefined => undefined;

/** A player leaves for good. An account with an open session cannot be deleted. */
async function leave({ open, gone }: Course, accountId: string, name: string): Promise<void> {
  if (gone.has(accountId) || (name === "delete" && open.has(accountId))) return;
  gone.add(accountId);
  await (name === "block" ? platform.block(accountId) : platform.deleteAccount(accountId));
}

/** Plays with a session, or with the one that has begun already. */
async function play(
  { id, open }: Course,
  accountId: string,
  { name, performance }: { readonly name: string; readonly performance: number },
): Promise<void> {
  const begun = open.get(accountId);
  if (name === "play") {
    if (begun === undefined) await platform.play(accountId, id, performance).catch(ignoreRefusal);
    return;
  }
  if (name === "begin") {
    const attempt = await platform.begin(accountId, id).catch(ignoreRefusal);
    if (attempt !== undefined) open.set(accountId, attempt);
    return;
  }
  if (begun === undefined) return;
  await (name === "refund" ? begun.server.failure() : begun.server.result({ performance }));
  open.delete(accountId);
}

/** What one player does. Whatever is not possible at the moment is refused by the platform, which must not change anything. */
async function act(
  course: Course,
  accountId: string,
  { name, performance = 700 }: { readonly name: string; readonly performance?: number },
): Promise<void> {
  if (name === "block" || name === "delete") return leave(course, accountId, name);
  if (name !== "enter" && name !== "enter twice") {
    return play(course, accountId, { name, performance });
  }
  const tabs = name === "enter" ? 1 : 2;
  await Promise.all(Array.from({ length: tabs }, () => platform.enter(accountId, course.id)));
}

async function carryOut(course: Course, step: Operation): Promise<void> {
  if ("player" in step) return act(course, course.players[step.player] ?? "", step);
  if ("minutes" in step) return platform.clock.moveBy(step.minutes * 60 * SECOND);
  if (step.name === "cancel") {
    await platform.cancelTournament(course.id);
    return;
  }
  const runs = step.name === "close" ? 1 : 2;
  await Promise.all(Array.from({ length: runs }, () => platform.module.close()));
}

const ends = new Map<string, number>();

interface Sequence {
  /** So many players enter at the start. Otherwise hardly any tournament has enough of them to end with prizes. */
  readonly entrants: number;
  readonly operations: readonly Operation[];
}

async function runTournament({ entrants, operations }: Sequence): Promise<void> {
  const id = await platform.open();
  const players: string[] = [];
  for (let index = 0; index < PLAYERS; index += 1) players.push(await platform.createEligible());
  const course: Course = { id, players, open: new Map(), gone: new Set() };
  for (const entrant of players.slice(0, entrants)) await platform.enter(entrant, id);
  for (const step of operations) await carryOut(course, step);
  // Whatever is still open ends, and then the tournament.
  for (const { server } of course.open.values()) await server.result({ performance: 400 });
  platform.clock.moveBy(2 * HOUR);
  await platform.passTime(60 * SECOND);
  await platform.passTime(20 * 60 * SECOND);
  await platform.module.close();

  const { state, participants } = await platform.readPage(id);
  expect(["finalized", "cancelled"]).toContain(state);
  ends.set(state, (ends.get(state) ?? 0) + 1);
  expect(await platform.readPool(id)).toBe(0);
  const paidOut = (await platform.readPayouts(id)).reduce((sum, { amount }) => sum + amount, 0);
  expect(paidOut).toBe(participants * 100);
  const breaches = await findBreaches(platform.database, players, { sessions: "stand-ins" });
  expect(breaches).toEqual([]);
}

// [test:tournaments/sc-002#1]
it("Any order of operations leaves an empty pool", { timeout: timeLimit(600_000) }, async () => {
  const arbitrary = record({
    entrants: nat(PLAYERS),
    operations: array(operation, { maxLength: MAX_OPERATIONS, size: "max" }),
  });
  const options = { arbitrary, cases: SEQUENCES };
  await checkProperty("an empty pool", options, runTournament);
  // Otherwise the sequences would say less than they seem to.
  expect(ends.get("finalized") ?? 0).toBeGreaterThan(0);
  expect(ends.get("cancelled") ?? 0).toBeGreaterThan(0);
});

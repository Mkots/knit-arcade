import { randomUUID } from "node:crypto";

import { checkProperty, timeLimit } from "@knit-arcade/properties";
import { array, constant, constantFrom, integer, nat, oneof, record } from "fast-check";
import { afterAll, beforeAll, expect, it } from "vitest";

import { type ExchangeAnswer, startExchange, type TestExchange } from "./exchange-support.ts";
import { findBreaches } from "./properties/invariants.ts";
import { describeStitches } from "./wallet/fixture.ts";

const SEQUENCES = 10;
const REQUESTS = 100;
const HOUR_MS = 60 * 60 * 1000;
const START = { beads: 1000, stitches: 30_000 };

let platform: TestExchange;
beforeAll(async () => {
  platform = await startExchange();
});
afterAll(() => platform[Symbol.asyncDispose]());

/** One request, and what happens to the player before it. */
const request = record({
  stitches: oneof(
    { weight: 6, arbitrary: integer({ min: 1, max: 40 }).map((steps) => steps * 100) },
    { weight: 2, arbitrary: integer({ min: 41, max: 110 }).map((steps) => steps * 100) },
    { weight: 1, arbitrary: integer({ min: -200, max: 12_000 }) },
    { weight: 1, arbitrary: constant(100.5) },
  ),
  /** How far the beads are from the rate. */
  error: oneof({ weight: 9, arbitrary: constant(0) }, constantFrom(-1, 1)),
  /** Few keys, so that many requests repeat an earlier one or contradict it. */
  key: nat(60),
  repeatsLast: oneof({ weight: 4, arbitrary: constant(false) }, constant(true)),
  hours: oneof({ weight: 3, arbitrary: constant(0) }, integer({ min: 1, max: 12 })),
  earned: oneof({ weight: 9, arbitrary: constant(0) }, integer({ min: 1, max: 15_000 })),
});
type Request = Parameters<Parameters<typeof request.map>[0]>[0];

interface Order {
  readonly stitches: number;
  readonly beads: number;
  readonly key: string;
}

/** What has to come out for one player by the rules of the specification. */
interface Expected {
  beads: number;
  stitches: number;
  readonly perDay: Map<string, number>;
  readonly done: Map<string, Order>;
}

function expectAnswer(expected: Expected, order: Order, day: string): string {
  const { stitches, beads, key } = order;
  if (!Number.isInteger(stitches) || stitches <= 0 || stitches % 100 !== 0) {
    return "invalid_request";
  }
  const earlier = expected.done.get(key);
  if (earlier !== undefined) {
    const isSame = earlier.stitches === stitches && earlier.beads === beads;
    return isSame ? "repeated" : "idempotency_conflict";
  }
  if (beads * 20 !== stitches) return "quote_outdated";
  const exchanged = (expected.perDay.get(day) ?? 0) + stitches;
  if (exchanged > 10_000) return "exchange_limit_reached";
  if (stitches > expected.stitches) return "insufficient_balance";
  expected.stitches -= stitches;
  expected.beads += beads;
  expected.perDay.set(day, exchanged);
  expected.done.set(key, order);
  return "exchanged";
}

function describeAnswer({ exchange, isRepetition, code }: ExchangeAnswer): string {
  if (exchange === undefined) return code ?? "nothing";
  return isRepetition ? "repeated" : "exchanged";
}

const outcomes = new Map<string, number>();

/** One player who sends one request after the other. */
async function play(requests: readonly Request[]): Promise<void> {
  const player = await platform.createPlayerWithStitches(START.stitches);
  const keys = Array.from({ length: 61 }, () => randomUUID());
  const expected: Expected = { ...START, perDay: new Map(), done: new Map() };
  let last: Order | undefined;
  for (const { stitches, error, key, repeatsLast, hours, earned } of requests) {
    platform.clock.moveBy(hours * HOUR_MS);
    if (earned > 0) {
      await platform.post(describeStitches(player, earned));
      expected.stitches += earned;
    }
    const fresh = { stitches, beads: Math.trunc(stitches / 20) + error, key: keys[key] ?? "" };
    const order: Order = repeatsLast && last !== undefined ? last : fresh;
    last = order;
    const day = platform.clock().toISOString().slice(0, 10);
    const result = describeAnswer(await platform.exchange(player, order.stitches, order));
    expect(result).toBe(expectAnswer(expected, order, day));
    outcomes.set(result, (outcomes.get(result) ?? 0) + 1);
  }
  const ledger = (await platform.readLedger(player)).filter(({ kind }) => kind === "exchange");
  const removed = ledger.reduce((sum, { amount }) => sum + Math.min(amount, 0), 0);
  const added = ledger.reduce((sum, { amount }) => sum + Math.max(amount, 0), 0);
  expect(0 - removed).toBe(20 * added);
  expect(await platform.balances(player)).toEqual({
    beads: expected.beads,
    stitches: expected.stitches,
  });
  expect(await platform.readExchanges(player)).toHaveLength(expected.done.size);
  expect(await findBreaches(platform.database, [player])).toEqual([]);
}

// [test:currency-exchange/sc-002#1]
it(
  `leaves 20 stitches for each bead after ${SEQUENCES * REQUESTS} random requests`,
  async () => {
    const requests = array(request, { minLength: REQUESTS, maxLength: REQUESTS, size: "max" });
    await checkProperty(
      "20 stitches for each bead",
      { arbitrary: requests, cases: SEQUENCES },
      play,
    );
    // Otherwise the requests would say less than they seem to.
    for (const outcome of ["exchanged", "repeated", "invalid_request", "exchange_limit_reached"]) {
      expect(outcomes.get(outcome) ?? 0).toBeGreaterThan(0);
    }
  },
  timeLimit(300_000),
);

import { checkProperty, timeLimit } from "@knit-arcade/properties";
import type { Arbitrary } from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type Arcade, startArcade } from "./arcade.ts";
import { findBreaches } from "./invariants.ts";
import { carryOut, courses, createDefect, finish, settleOnce, startCourse } from "./operations.ts";

/** Each case has two years for itself, because seasons and tournaments end for everybody. */
const YEARS = 2;
const FIRST_YEAR = 2030;
/** After so many cases, the arcade begins anew. So its tables stay small, and its years stay possible. */
const CASES_TOGETHER = 100;

let arcade: Arcade;
/** Since the arcade was empty. */
let cases = 0;
beforeAll(async () => {
  arcade = await startArcade();
});
afterAll(() => arcade[Symbol.asyncDispose]());

async function startCase(instant: Date): Promise<void> {
  if (cases >= CASES_TOGETHER) {
    await arcade.reset();
    cases = 0;
  }
  const year = FIRST_YEAR + YEARS * cases + (instant.getUTCFullYear() % YEARS);
  cases += 1;
  const start = new Date(instant);
  start.setUTCFullYear(year);
  await arcade.startAt(start);
}

type Case = typeof courses extends Arbitrary<infer Value> ? Value : never;

/** Plays one sequence with new players, and looks at all rules after each operation. */
async function play({ players, operations }: Case, settle: typeof settleOnce): Promise<void> {
  const course = await startCourse(arcade, players, settle);
  const ids = course.players.map(({ id }) => id);
  const expectOrder = async () => expect(await findBreaches(arcade.database, ids)).toEqual([]);
  for (const operation of operations) {
    await carryOut(course, operation);
    await expectOrder();
  }
  await finish(course);
  await expectOrder();
}

function checkEconomy(name: string, createSettle: () => typeof settleOnce): Promise<void> {
  return checkProperty(name, { arbitrary: courses }, async (sequence, clock) => {
    await startCase(clock());
    try {
      await play(sequence, createSettle());
    } catch (error) {
      // What a failed case leaves behind must not make a shorter one fail as well.
      cases = CASES_TOGETHER;
      throw error;
    }
  });
}

describe("The properties of value", () => {
  it("hold for all generated sequences", { timeout: timeLimit(1_800_000) }, async () => {
    const checking = checkEconomy("properties of value", () => settleOnce);
    await expect(checking).resolves.toBeUndefined();
  });

  it(
    "find a rule that pays twice when a result is repeated, with a short sequence",
    {
      timeout: timeLimit(1_800_000),
    },
    async () => {
      const failing = checkEconomy("double payment", createDefect);
      const error: unknown = await failing.then(
        () => undefined,
        (failure: unknown) => failure,
      );
      expect(error).toBeInstanceOf(Error);
      const { message } = Object(error);
      expect(message).toMatch(/PROPERTY_SEED=-?\d+/);
      const [, value = ""] = /^Value: (.*)$/m.exec(message) ?? [];
      // Playing means to start and to settle a session, and the repetition settles it again.
      expect(value.match(/"name":"[^"]+"/g)).toEqual([
        '"name":"play"',
        '"name":"repeat the last one"',
      ]);
    },
  );
});

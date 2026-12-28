import { checkProperty, timeLimit } from "@knit-arcade/properties";
import type { Arbitrary } from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type Arcade, startArcade } from "./arcade.ts";
import { findBreaches } from "./invariants.ts";
import {
  carryOut,
  createDefect,
  describeCourses,
  finish,
  MOST_OPERATIONS,
  settleOnce,
  startCourse,
} from "./operations.ts";

/** Each case has two months for itself, because seasons and tournaments end for everybody. */
const MONTHS = 2;
const FIRST_YEAR = 2030;
/** Each case plays the whole economy, so a pull request has fewer of them than of other properties. */
const SAMPLE = 40;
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
  // Hardly any sequence waits so long that it reaches the months of the next one.
  if (cases >= CASES_TOGETHER || arcade.clock().getTime() > Date.UTC(FIRST_YEAR, MONTHS * cases)) {
    await arcade.reset();
    cases = 0;
  }
  const first = Date.UTC(FIRST_YEAR, MONTHS * cases);
  cases += 1;
  // As far from the start of a month as the generated instant, or as close to its end.
  const [year, month] = [instant.getUTCFullYear(), instant.getUTCMonth()];
  const sinceStart = instant.getTime() - Date.UTC(year, month);
  const untilEnd = Date.UTC(year, month + 1) - instant.getTime();
  const second = Date.UTC(FIRST_YEAR, MONTHS * (cases - 1) + 1);
  await arcade.startAt(new Date(sinceStart < untilEnd ? first + sinceStart : second - untilEnd));
}

type Case = ReturnType<typeof describeCourses> extends Arbitrary<infer Value> ? Value : never;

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

function checkEconomy(
  name: string,
  { length, cases: wanted }: { readonly length: number; readonly cases?: number },
  createSettle: () => typeof settleOnce,
): Promise<void> {
  const options = {
    arbitrary: describeCourses(length),
    ...(wanted !== undefined && { cases: wanted }),
  };
  return checkProperty(name, options, async (sequence, clock) => {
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
  // [test:platform-quality/fr-004#1]
  it("hold for all generated sequences", { timeout: timeLimit(1_800_000) }, async () => {
    const checking = checkEconomy(
      "properties of value",
      { length: MOST_OPERATIONS, cases: SAMPLE },
      () => settleOnce,
    );
    await expect(checking).resolves.toBeUndefined();
  });

  // [test:platform-quality/fr-004-defect#1]
  it(
    "find a rule that pays twice when a result is repeated, with a short sequence",
    { timeout: timeLimit(1_800_000) },
    async () => {
      // Short sequences are made shorter in less time.
      const failing = checkEconomy("double payment", { length: 12 }, createDefect);
      const error: unknown = await failing.then(
        () => undefined,
        (failure: unknown) => failure,
      );
      expect(error).toBeInstanceOf(Error);
      const { message } = Object(error);
      expect(message).toMatch(/PROPERTY_SEED=-?\d+/);
      const [, value = ""] = /^Value: (.*)$/m.exec(message) ?? [];
      const names = [...value.matchAll(/"name":"([^"]+)"/g)].map(([, found]) => found);
      // Playing means to start and to settle a session, and the repetition settles it again.
      expect(names.length).toBeLessThanOrEqual(4);
      expect(names.some((found) => found === "play" || found === "settle")).toBe(true);
      expect(names.at(-1)).toBe("repeat the last one");
    },
  );
});

import * as fc from "fast-check";
import { z } from "zod";

import { createClock, type TestClock } from "./clock.ts";

const DEFAULT_CASES = 200;
const MONTHS = 24;

const settingsSchema = z.object({
  PROPERTY_CASES: z.coerce.number().int().positive().optional(),
  PROPERTY_SEED: z
    .string()
    .regex(/^-?\d+$/)
    .transform(Number)
    .optional(),
  PROPERTY_PATH: z
    .string()
    .regex(/^\d+(:\d+)*$/)
    .optional(),
});

interface PropertyOptions<Value> {
  /** Generates the value of a case, and makes it smaller after a failure. */
  readonly arbitrary: fc.Arbitrary<Value>;
  /** Where the clock of each case stands. Without it, the instant is generated too. */
  readonly instant?: Date;
  /** How many cases run if `PROPERTY_CASES` does not say it. */
  readonly cases?: number;
  /** How many independent sequences one value has, for a check that lets them meet. `PROPERTY_CASES` counts each of them. */
  readonly sequences?: number;
}

const HOUR_MS = 3_600_000;

/** How long a test of properties may take. If `PROPERTY_CASES` asks for more or less than usual, only the run itself has a limit. */
export function timeLimit(usualMs: number): number {
  return process.env["PROPERTY_CASES"] === undefined ? usualMs : 6 * HOUR_MS;
}

/**
 * Checks a rule with generated values. Everything that depends on chance has to come from the value, and everything that depends
 * on time from the clock, so that a failure can be repeated with what its message says.
 */
// [impl:platform-quality/fr-002#1]
export async function checkProperty<Value>(
  name: string,
  { arbitrary, instant, cases = DEFAULT_CASES, sequences = 1 }: PropertyOptions<Value>,
  check: (value: Value, clock: TestClock) => void | Promise<void>,
): Promise<void> {
  const settings = settingsSchema.parse(process.env);
  const instants = instant === undefined ? generateInstant() : fc.constant(instant);
  const property = fc.property(arbitrary, instants, async (value, start) => {
    await check(value, createClock(start));
  });
  const wanted = settings.PROPERTY_CASES;
  const numRuns = wanted === undefined ? cases : Math.ceil(wanted / sequences);
  const report = (details: fc.RunDetails<[Value, Date]>): void => {
    if (!details.failed) return;
    throw new Error(describe(name, details, numRuns * sequences), { cause: details.errorInstance });
  };
  await fc.assert(property, {
    numRuns,
    plugins: [() => ({ onAllRunsComplete: report })],
    ...(settings.PROPERTY_SEED !== undefined && { seed: settings.PROPERTY_SEED }),
    ...(settings.PROPERTY_PATH !== undefined && { path: settings.PROPERTY_PATH }),
  });
}

const startOf = (month: number): number => Date.UTC(2030, month);

/** Any instant of two years, and as often the seconds around the start of a month, which always starts a day as well. */
function generateInstant(): fc.Arbitrary<Date> {
  const anywhere = fc.integer({ min: startOf(0), max: startOf(MONTHS) - 1 });
  const aroundMonth = fc
    .tuple(fc.integer({ min: 1, max: MONTHS - 1 }), fc.integer({ min: -1000, max: 1000 }))
    .map(([month, offset]) => startOf(month) + offset);
  return fc.oneof(anywhere, aroundMonth).map((time) => new Date(time));
}

function describe<Value>(
  name: string,
  { seed, counterexample, ...details }: fc.RunDetails<[Value, Date]>,
  cases: number,
): string {
  const search = `PROPERTY_SEED=${seed} PROPERTY_CASES=${cases}`;
  if (counterexample === null) {
    const { numRuns, numSkips } = details;
    return `${name}: only ${numRuns} cases ran, and the check refused ${numSkips} values\nSearch: ${search}`;
  }
  const [value, instant] = counterexample;
  const { errorInstance: error, counterexamplePath: path } = details;
  return [
    `${name}: ${error instanceof Error ? error.message : String(error)}`,
    `Value: ${fc.stringify(value)}`,
    `Instant: ${instant.toISOString()}`,
    `Repeat this test alone with PROPERTY_SEED=${seed} PROPERTY_PATH=${path}`,
    // The path does not say which commands of a sequence ran.
    `For commands of a model, repeat the whole search with ${search}`,
  ].join("\n");
}

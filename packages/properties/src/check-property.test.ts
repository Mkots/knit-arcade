import * as fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { checkProperty, timeLimit } from "./check-property.ts";

// A property is searched with a set seed here, whatever the run itself was started with.
beforeEach(() => {
  vi.stubEnv("PROPERTY_CASES", undefined);
  vi.stubEnv("PROPERTY_SEED", "42");
  vi.stubEnv("PROPERTY_PATH", undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

type Options<Value> = Parameters<typeof checkProperty<Value>>[1];
type Check<Value> = Parameters<typeof checkProperty<Value>>[2];

/** The message of the property that has to fail. */
async function fail<Value>(options: Options<Value>, check: Check<Value>): Promise<string> {
  try {
    await checkProperty("A property", options, check);
  } catch (error) {
    if (error instanceof Error) return error.message;
    throw error;
  }
  throw new Error("The property holds");
}

/** Sets the variables that the message names for the repetition. */
function repeat(message: string): void {
  const [, seed = "", path = ""] =
    /PROPERTY_SEED=(-?\d+) PROPERTY_PATH=([\d:]+)/.exec(message) ?? [];
  vi.stubEnv("PROPERTY_SEED", seed);
  vi.stubEnv("PROPERTY_PATH", path);
}

const readInstant = (message: string) => /^Instant: (.+)$/m.exec(message)?.[1];
const readValue = (message: string) => /^Value: (.+)$/m.exec(message)?.[1];

describe("A property", () => {
  // [test:platform-quality/fr-002#1]
  it("fails again in the same way with the printed seed, path and instant", async () => {
    const failing: string[] = [];
    // Depends on chance and on time.
    const check: Check<number[]> = async (numbers, clock) => {
      const before = clock();
      clock.moveBy(1000);
      if (numbers.length < 3 || clock().getUTCSeconds() < 5) return;
      failing.push(`${JSON.stringify(numbers)} at ${before.toISOString()}`);
      throw new Error(`Broken by ${numbers.length} numbers`);
    };
    const options = { arbitrary: fc.array(fc.integer()) };

    const first = await fail(options, check);
    const [last] = failing.slice(-1);
    expect(first).toContain("Broken by 3 numbers");
    expect(`${readValue(first)} at ${readInstant(first)}`).toBe(last);

    vi.stubEnv("PROPERTY_SEED", undefined);
    repeat(first);
    failing.length = 0;
    const second = await fail(options, check);
    expect(readValue(second)).toBe(readValue(first));
    expect(readInstant(second)).toBe(readInstant(first));
    expect(second).toContain("Broken by 3 numbers");
    // The repetition starts with the failure instead of searching for it.
    expect(failing[0]).toBe(last);

    // An instant that the test gives is printed too.
    vi.stubEnv("PROPERTY_PATH", undefined);
    const instant = new Date("2030-01-31T23:59:50.000Z");
    const given = await fail({ ...options, instant }, check);
    expect(readInstant(given)).toBe("2030-01-31T23:59:50.000Z");
  });

  it("prints the shortest value that it finds", async () => {
    const message = await fail({ arbitrary: fc.array(fc.nat()) }, (numbers) => {
      expect(numbers.length).toBeLessThan(2);
    });
    expect(readValue(message)).toBe("[0,0]");
  });

  it("repeats the whole search with the seed alone, as sequences of commands need it", async () => {
    vi.stubEnv("PROPERTY_CASES", "50");
    vi.stubEnv("PROPERTY_SEED", undefined);
    const add: fc.Command<{ count: number }, undefined> = {
      check: () => true,
      run: (model) => {
        model.count += 1;
        expect(model.count).toBeLessThan(4);
      },
      toString: () => "add",
    };
    const options = { arbitrary: fc.commands([fc.constant(add)]) };
    const check = (commands: Iterable<typeof add>) => {
      fc.modelRun(() => ({ model: { count: 0 }, real: undefined }), commands);
    };
    const first = await fail(options, check);
    expect(readValue(first)).toContain("add,add,add,add");
    const [, seed = "", cases = ""] =
      /PROPERTY_SEED=(-?\d+) PROPERTY_CASES=(\d+)/.exec(first) ?? [];
    expect(cases).toBe("50");
    vi.stubEnv("PROPERTY_SEED", seed);
    expect(await fail(options, check)).toBe(first);
  });

  it("runs 200 cases, or as many as the property or the environment wants", async () => {
    let runs = 0;
    const count = async (options: { cases?: number; sequences?: number } = {}) => {
      runs = 0;
      await checkProperty("Counted", { arbitrary: fc.nat(), ...options }, () => void (runs += 1));
      return runs;
    };
    expect(await count()).toBe(200);
    expect(await count({ cases: 20 })).toBe(20);
    vi.stubEnv("PROPERTY_CASES", "30");
    expect(await count({ cases: 20 })).toBe(30);
    // A value with several sequences counts for as many.
    expect(await count({ cases: 20, sequences: 8 })).toBe(4);
  });

  it("has hours if the environment wants another number of cases", () => {
    expect(timeLimit(1000)).toBe(1000);
    vi.stubEnv("PROPERTY_CASES", "5000");
    expect(timeLimit(1000)).toBeGreaterThan(3_600_000);
  });

  it("gives each case a clock of its own, often close to the end of a day or a month", async () => {
    const instants: Date[] = [];
    await checkProperty("Instants", { arbitrary: fc.constant(0) }, (_, clock) => {
      instants.push(clock());
      clock.moveTo(new Date("2000-01-01T00:00:00.000Z"));
    });
    expect(instants.every((instant) => instant.getUTCFullYear() >= 2030)).toBe(true);
    const lateMonths = instants.filter((instant) => {
      const next = new Date(instant.getTime() + 1000);
      return next.getUTCMonth() !== instant.getUTCMonth();
    });
    expect(lateMonths.length).toBeGreaterThan(5);
  });

  it("does not hold if it refuses nearly every value", async () => {
    const message = await fail({ arbitrary: fc.nat() }, () => fc.pre(false));
    expect(message).toContain("A property");
    expect(message).toContain("PROPERTY_SEED=");
  });

  it.each([
    ["PROPERTY_CASES", "0"],
    ["PROPERTY_SEED", "seven"],
    ["PROPERTY_SEED", ""],
    ["PROPERTY_PATH", "../1"],
  ])("names %s if its value cannot be used", async (name, value) => {
    vi.stubEnv(name, value);
    expect(await fail({ arbitrary: fc.nat() }, () => {})).toContain(name);
  });
});

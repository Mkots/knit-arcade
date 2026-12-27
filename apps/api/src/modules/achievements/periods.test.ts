import { expect, it } from "vitest";

import { type Cause, periodOf } from "./rules.ts";
import { createMemory, describeRule } from "./test-support.ts";

const session = (instant: string): Cause => {
  const occurredAt = new Date(instant);
  return {
    kind: "session",
    gameId: "meteor-rush",
    performance: 1,
    occurredAt,
    recordedAt: occurredAt,
  };
};
const SEASON = { kind: "season" } as const;
const WINDOW = {
  kind: "window",
  startsAt: new Date("2027-01-30T00:00:00.000Z"),
  endsAt: new Date("2027-02-02T00:00:00.000Z"),
} as const;

// [test:achievements/fr-004#1]
it("A seasonal achievement starts again, a permanent one goes on", () => {
  const thresholds = { bronze: 1, silver: 2, gold: 3 };
  const seasonal = describeRule({ id: "seasonal", period: SEASON, thresholds });
  const permanent = describeRule({ id: "permanent", thresholds });
  const memory = createMemory([seasonal, permanent]);
  for (const day of ["29", "30", "31"]) memory.process(session(`2027-01-${day}T12:00:00.000Z`));

  const february = new Date("2027-02-01T00:00:00.000Z");
  expect(memory.valueAt(seasonal, february)).toBe(0);
  expect(memory.valueAt(permanent, february)).toBe(3);
  memory.process(session(february.toISOString()));
  expect(memory.progress()).toEqual({
    "permanent permanent": 4,
    "seasonal 2027-01": 3,
    "seasonal 2027-02": 1,
  });
  expect(memory.tiers().filter((tier) => tier.startsWith("seasonal"))).toEqual([
    "seasonal 2027-01 bronze",
    "seasonal 2027-01 silver",
    "seasonal 2027-01 gold",
    "seasonal 2027-02 bronze",
  ]);
  expect(memory.tiers().filter((tier) => tier.startsWith("permanent"))).toHaveLength(3);
});

it("A window contains its start and not its end", () => {
  const rule = describeRule({ period: WINDOW });
  const keyAt = (instant: string) => periodOf(rule, new Date(instant));
  expect(keyAt("2027-01-29T23:59:59.999Z")).toBeUndefined();
  expect(keyAt("2027-01-30T00:00:00.000Z")).toBe("window");
  // It goes on over the end of a season.
  expect(keyAt("2027-02-01T00:00:00.000Z")).toBe("window");
  expect(keyAt("2027-02-01T23:59:59.999Z")).toBe("window");
  expect(keyAt("2027-02-02T00:00:00.000Z")).toBeUndefined();
});

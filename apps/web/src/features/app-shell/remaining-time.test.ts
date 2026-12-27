import { describe, expect, it } from "vitest";

import { formatsFor } from "../language/formats.ts";
import { remainingSeconds } from "./remaining-time.ts";

const NOW = "2027-01-10T09:30:00.000Z";
const HOUR_MS = 3_600_000;
const { duration } = formatsFor("en");

describe("The remaining time of a booster", () => {
  it.each([
    ["2027-01-10T11:30:00.000Z", 0, 7200, "2 hr"],
    ["2027-01-10T11:30:00.000Z", 1, 7199.999, "2 hr"],
    ["2027-01-10T11:30:00.000Z", 60_000, 7140, "1 hr 59 min"],
    ["2027-01-11T09:30:00.000Z", 0, 86_400, "24 hr"],
    ["2027-01-10T11:30:00.000Z", 2 * HOUR_MS - 1, 0.001, "1 min"],
    ["2027-01-10T11:30:00.000Z", 2 * HOUR_MS, 0, "0 min"],
    ["2027-01-10T11:30:00.000Z", 3 * HOUR_MS, 0, "0 min"],
  ])("until %s is after %i ms %d seconds, shown as %s", (endsAt, elapsedMs, seconds, text) => {
    const remaining = remainingSeconds({ endsAt, now: NOW, elapsedMs });
    expect(remaining).toBeCloseTo(seconds, 6);
    expect(duration(remaining)).toBe(text);
  });
});

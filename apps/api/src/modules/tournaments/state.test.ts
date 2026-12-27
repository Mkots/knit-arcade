import { expect, it } from "vitest";

import { describeState } from "./state.ts";

const window = {
  startsAt: new Date("2027-02-01T00:00:00.000Z"),
  endsAt: new Date("2027-02-02T00:00:00.000Z"),
};

it.each([
  ["2027-01-31T23:59:59.999Z", "scheduled"],
  ["2027-02-01T00:00:00.000Z", "running"],
  ["2027-02-01T23:59:59.999Z", "running"],
  ["2027-02-02T00:00:00.000Z", "closing"],
])("at %s an open tournament is %s", (now, state) => {
  expect(describeState({ ...window, state: "open" }, new Date(now))).toBe(state);
});

it.each(["closing", "finalized", "cancelled"] as const)("stays %s at any time", (state) => {
  for (const now of [window.startsAt, window.endsAt]) {
    expect(describeState({ ...window, state }, now)).toBe(state);
  }
});

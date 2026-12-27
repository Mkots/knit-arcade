import { checkProperty } from "@knit-arcade/properties";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { boundsOf, seasonAfter, seasonBefore, seasonOf } from "./calendar.ts";

const LAST_MOMENT = 1;
const DAY = 24 * 60 * 60 * 1000;

describe("The calendar of the seasons", () => {
  // [test:seasons/fr-001#1]
  it.each([
    ["2027-02", 28, "2027-02-01T00:00:00.000Z", "2027-03-01T00:00:00.000Z"],
    ["2028-02", 29, "2028-02-01T00:00:00.000Z", "2028-03-01T00:00:00.000Z"],
    ["2027-04", 30, "2027-04-01T00:00:00.000Z", "2027-05-01T00:00:00.000Z"],
    ["2027-12", 31, "2027-12-01T00:00:00.000Z", "2028-01-01T00:00:00.000Z"],
  ])("starts and ends %s with its %i days at midnight UTC", (seasonId, days, start, end) => {
    const { startsAt, endsAt } = boundsOf(seasonId);
    expect([startsAt.toISOString(), endsAt.toISOString()]).toEqual([start, end]);
    expect(endsAt.getTime() - startsAt.getTime()).toBe(days * DAY);
    expect(seasonOf(startsAt)).toBe(seasonId);
    expect(seasonOf(endsAt)).not.toBe(seasonId);
  });

  // [test:seasons/fr-002#1]
  it("puts charges at 23:59:59.999 and at 00:00:00.000 into different seasons", () => {
    expect(seasonOf(new Date("2027-01-31T23:59:59.999Z"))).toBe("2027-01");
    expect(seasonOf(new Date("2027-02-01T00:00:00.000Z"))).toBe("2027-02");
  });

  // [test:seasons/fr-002-tournament#1]
  it("puts a tournament that ends on 1 February at 00:00:00.000 into January", () => {
    const end = new Date("2027-02-01T00:00:00.000Z");
    // The instant that every consequence of a tournament carries.
    expect(seasonOf(new Date(end.getTime() - LAST_MOMENT))).toBe("2027-01");
  });

  it("has exactly one season for each instant, between its neighbours", async () => {
    await checkProperty("One season", { arbitrary: fc.constant(null) }, (_, clock) => {
      const now = clock().getTime();
      const seasonId = seasonOf(clock());
      const contains = (id: string) => {
        const { startsAt, endsAt } = boundsOf(id);
        return startsAt.getTime() <= now && now < endsAt.getTime();
      };
      const [before, after] = [seasonBefore(seasonId), seasonAfter(seasonId)];
      expect([before, seasonId, after].map(contains)).toEqual([false, true, false]);
      expect(boundsOf(before).endsAt).toEqual(boundsOf(seasonId).startsAt);
      expect(boundsOf(after).startsAt).toEqual(boundsOf(seasonId).endsAt);
      expect([before, seasonId, after].toSorted()).toEqual([before, seasonId, after]);
    });
  });

  it.each(["2027-13", "2027-00", "2027-1", "January"])("refuses %s, which is no season", (id) => {
    expect(() => boundsOf(id)).toThrow("no season");
  });
});

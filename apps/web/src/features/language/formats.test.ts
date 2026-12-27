import { describe, expect, it } from "vitest";

import { instantTexts } from "../../texts/instant.ts";
import { formatsFor } from "./formats.ts";
import { textsIn } from "./texts.ts";

const { number, plural, duration, instant, season, day } = formatsFor("en");
const texts = textsIn(instantTexts, "en");

/** Browsers and versions of Node.js use different spaces before AM and PM. */
const plain = (text: string): string => text.replaceAll(/\s/g, " ");

const showEnd = (value: string, timeZone: string): string => {
  const date = new Date(value);
  return plain(texts.both(instant(date, timeZone), instant(date, "UTC")));
};

// [test:app-shell/fr-018#1]
describe("The end of a season is shown in local time and in UTC", () => {
  it.each([
    ["UTC", "Feb 1, 2027, 12:00 AM (Feb 1, 2027, 12:00 AM UTC)"],
    ["Europe/Berlin", "Feb 1, 2027, 1:00 AM (Feb 1, 2027, 12:00 AM UTC)"],
    ["America/Los_Angeles", "Jan 31, 2027, 4:00 PM (Feb 1, 2027, 12:00 AM UTC)"],
  ])("in %s", (timeZone, expected) => {
    expect(showEnd("2027-02-01T00:00:00.000Z", timeZone)).toBe(expected);
  });

  it("on the day on which the clocks change", () => {
    // Berlin goes from 2:00 to 3:00 at 01:00 UTC.
    expect(showEnd("2027-03-28T00:59:00.000Z", "Europe/Berlin")).toContain("1:59 AM (");
    expect(showEnd("2027-03-28T01:00:00.000Z", "Europe/Berlin")).toContain("3:00 AM (");
  });

  it("with the word UTC until the time zone is known", () => {
    const utc = instant(new Date("2027-02-01T00:00:00.000Z"), "UTC");
    expect(plain(texts.utc(utc))).toBe("Feb 1, 2027, 12:00 AM UTC");
  });

  it("as a day in UTC", () => {
    expect(day("2027-01-05")).toBe("January 5");
  });

  it("with the name of its month in UTC", () => {
    expect(season("2027-01")).toBe("January 2027");
  });

  it("next to numbers, amounts and durations in the format of the language", () => {
    expect(number(1_234_567)).toBe("1,234,567");
    const beads = { one: "bead", other: "beads" };
    expect([0, 1, 1250].map((count) => plural(count, beads))).toEqual([
      "0 beads",
      "1 bead",
      "1,250 beads",
    ]);
    expect([0, 1, 3600, 3601].map((seconds) => plain(duration(seconds)))).toEqual([
      "0 min",
      "1 min",
      "1 hr",
      "1 hr 1 min",
    ]);
  });
});

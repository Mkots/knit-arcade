import { randomUUID } from "node:crypto";

import type { JsonValue } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MEDIA_URL, startRewards, type TestRewards } from "./setup.ts";

let platform: TestRewards;
beforeAll(async () => {
  platform = await startRewards();
});
afterAll(() => platform[Symbol.asyncDispose]());

const picture = {
  path: "public/cms/winter.webp",
  width: 1600,
  height: 600,
  type: "image/webp",
  bytes: 184_320,
  alt: null,
};
const shownPicture = {
  url: `${MEDIA_URL}/public/cms/winter.webp`,
  width: 1600,
  height: 600,
  alt: null,
};

/** The accepted example of the contract, for the month that a test wants. */
const describeTheme = (month: string, change: Readonly<Record<string, JsonValue>> = {}) => ({
  month,
  title: { en: "Winter Wool" },
  description: { en: "A warm start into the year." },
  picture,
  days: [{ day: 1, text: { en: "A new thread" } }],
  ...change,
});

// [test:daily-rewards/fr-017#1]
describe("A definition of a month", () => {
  it("sets its texts and pictures, and never its rewards", async () => {
    const player = await platform.registerAt("2027-01-01T10:00:00.000Z");
    platform.moveTo("2027-01-10T10:00:00.000Z");
    const before = await platform.readCalendar(player);
    const id = randomUUID();
    const days = [
      { day: 1, text: { en: "A new thread" } },
      { day: 31, picture },
    ];
    expect(await platform.publishTheme(describeTheme("2027-01", { days }), { id })).toEqual([
      "accepted",
    ]);
    for (const query of ["", "?locale=en", "?locale=xx", "?locale=constructor"]) {
      const calendar = await platform.readCalendar(player, query);
      expect(calendar.theme).toEqual({
        title: "Winter Wool",
        description: "A warm start into the year.",
        picture: shownPicture,
      });
      expect(calendar.days[0]).toMatchObject({ text: "A new thread", picture: null });
      expect(calendar.days[30]).toMatchObject({ text: null, picture: shownPicture });
      const plain = calendar.days.map((day) => Object.assign(day, { text: null, picture: null }));
      expect(plain).toEqual(before.days);
    }

    // In the middle of the month, and then for another one.
    const changed = describeTheme("2027-01", { title: { en: "Spring Wool" } });
    await platform.publishTheme(changed, { id, version: 2 });
    expect((await platform.readCalendar(player)).theme?.title).toBe("Spring Wool");
    await platform.publishTheme(describeTheme("2027-03"), { id, version: 3 });
    expect((await platform.readCalendar(player)).theme).toBeNull();
  });

  it.each<[string, JsonValue, string[]]>([
    [
      "an amount",
      describeTheme("2027-05", { days: [{ day: 1, stitches: 500 }] }),
      ["days.0.stitches unknown_field"],
    ],
    [
      "boosters and prices",
      describeTheme("2027-05", { price: 1, booster: "xp" }),
      ["booster unknown_field", "price unknown_field"],
    ],
    [
      "days that the month does not have",
      describeTheme("2027-02", { days: [{ day: 0 }, { day: 28 }, { day: 29 }, { day: 32 }] }),
      ["days.0.day out_of_range", "days.2.day out_of_range", "days.3.day out_of_range"],
    ],
    [
      "a day twice",
      describeTheme("2027-05", { days: [{ day: 3 }, { day: 4 }, { day: 3 }] }),
      ["days.2.day not_unique"],
    ],
    ["a month that does not exist", describeTheme("2027-13"), ["month invalid"]],
    [
      "a picture with a text",
      describeTheme("2027-05", { picture: { ...picture, alt: { en: "Wool" } } }),
      ["picture.alt invalid"],
    ],
    [
      "several mistakes, and all of them are named",
      {
        month: "2027-02",
        title: { en: "" },
        description: { en: "x".repeat(301) },
        days: [{ day: 30, text: { en: "x".repeat(121) } }],
      },
      [
        "days.0.day out_of_range",
        "days.0.text.en too_long",
        "description.en too_long",
        "picture required",
        "title.en too_short",
      ],
    ],
  ])("is refused with %s", async (_name, document, reasons) => {
    expect((await platform.publishTheme(document)).toSorted()).toEqual(reasons);
    const themes = platform.database.selectFrom("platform.calendar_theme").select("id");
    const months = await themes.where("month", "in", ["2027-02", "2027-05"]).execute();
    expect(months).toEqual([]);
  });

  it("is refused if another one has the month, also at the same time", async () => {
    const answers = await Promise.all(
      [1, 2].map(() => platform.publishTheme(describeTheme("2027-06"))),
    );
    expect(answers.flat().toSorted()).toEqual(["accepted", "month not_unique"]);
  });

  it("cannot be withdrawn", async () => {
    const id = randomUUID();
    await platform.publishTheme(describeTheme("2027-07"), { id });
    expect(await platform.publishTheme(null, { id, version: 2 })).toEqual([
      " withdrawal_not_possible",
    ]);
  });
});

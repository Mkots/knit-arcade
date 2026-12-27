import { checkProperty } from "@knit-arcade/properties";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { type Conditions, type LobbyVisitor, selectContent } from "./select-content.ts";

const NOON = "2027-03-05T12:00:00.000Z";
const guest: LobbyVisitor = { kind: "guest" };
const player = (level?: number): LobbyVisitor => ({ kind: "player", level });

const create = (id: string, change: Partial<Conditions> = {}) => ({
  id,
  document: {
    audience: "everybody",
    levels: null,
    startsAt: null,
    endsAt: null,
    priority: 50,
    ...change,
  } satisfies Conditions,
});
type Entry = ReturnType<typeof create>;

const select = (entries: readonly Entry[], visitor: LobbyVisitor = guest, instant = NOON) =>
  selectContent(entries, visitor, new Date(instant)).map(({ id }) => id);
const isShown = (change: Partial<Conditions>, visitor?: LobbyVisitor, instant?: string) =>
  select([create("one", change)], visitor, instant).length === 1;
const seenBy = (audience: Conditions["audience"]) =>
  [guest, player(3), player()].map((visitor) => isShown({ audience }, visitor));

describe("A banner is there for its audience, levels and time only", () => {
  it("follows the audience", () => {
    expect(seenBy("guests")).toEqual([true, false, false]);
    expect(seenBy("players")).toEqual([false, true, true]);
    expect(seenBy("everybody")).toEqual([true, true, true]);
  });

  it("follows the levels, of which both ends count", () => {
    const change = { audience: "players", levels: { from: 10, to: 20 } } as const;
    const levels = [9, 10, 20, 21, undefined];
    expect(levels.map((level) => isShown(change, player(level)))).toEqual([
      false,
      true,
      true,
      false,
      false,
    ]);
    expect(isShown(change, guest)).toBe(false);
  });

  it("follows the time, whose end does not count", () => {
    const change = { startsAt: NOON, endsAt: "2027-03-05T14:00:00.000Z" };
    const at = (time: string) => isShown(change, guest, `2027-03-05T${time}Z`);
    expect(["11:59:59.999", "12:00:00.000", "13:59:59.999", "14:00:00.000"].map(at)).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(isShown({ startsAt: NOON }, guest, "2099-01-01T00:00:00.000Z")).toBe(true);
    expect(isShown({ endsAt: NOON }, guest, "2020-01-01T00:00:00.000Z")).toBe(true);
  });
});

describe("The order follows priority, range, start and identifier", () => {
  const players = { audience: "players" } as const;
  const inOrder = [
    create("f", { ...players, priority: 51 }),
    create("e", { ...players, levels: { from: 5, to: 5 } }),
    create("d", { ...players, levels: { from: 1, to: 10 } }),
    create("c", { ...players, startsAt: "2027-03-05T11:00:00.000Z" }),
    create("a", { ...players, startsAt: "2027-03-05T10:00:00.000Z" }),
    create("b", { ...players, startsAt: "2027-03-05T10:00:00.000Z" }),
    create("0", players),
    create("9", { ...players, priority: 0, levels: { from: 5, to: 5 } }),
  ];

  it("orders them by each rule in turn", () => {
    const expected = inOrder.map(({ id }) => id);
    expect(select(inOrder, player(5))).toEqual(expected);
    expect(select(inOrder.toReversed(), player(5))).toEqual(expected);
  });

  it("does not depend on the order in which they come", async () => {
    const arbitrary = fc.shuffledSubarray(inOrder, { minLength: inOrder.length });
    await checkProperty("the order of the lobby", { arbitrary }, (entries) => {
      expect(select(entries, player(5))).toEqual(inOrder.map(({ id }) => id));
    });
  });
});

// [test:lobby-content/fr-003-range#1]
it("Two banners with priority 50, one without a range and one for levels 10 to 20", () => {
  const entries = [
    create("a", { audience: "players", startsAt: "2027-03-05T11:00:00.000Z" }),
    create("b", { audience: "players", levels: { from: 10, to: 20 } }),
    create("c", { audience: "players", levels: { from: 1, to: 60 } }),
  ];
  expect(select(entries, player(15))).toEqual(["b", "a", "c"]);
  expect(select(entries, player(9))).toEqual(["a", "c"]);
});

import { describe, expect, it } from "vitest";

import { seasonOrder, type Standing } from "./season-order.ts";

const A = "0197a000-0000-7000-8000-00000000000a";
const B = "0197a000-0000-7000-8000-00000000000b";

const describePlayer = (accountId: string, xp: number, second = 0): Standing => ({
  accountId,
  xp,
  xpReachedAt: new Date(Date.UTC(2027, 0, 4, 18, 0, second)),
});

describe("The order of a season", () => {
  it.each([
    ["more XP", describePlayer(B, 501, 9), describePlayer(A, 500, 1)],
    ["the same XP, reached earlier", describePlayer(B, 500, 1), describePlayer(A, 500, 2)],
    ["the lower identifier, if all else is equal", describePlayer(A, 500), describePlayer(B, 500)],
  ])("puts %s first", (_, first, second) => {
    expect([second, first].toSorted(seasonOrder)).toEqual([first, second]);
    expect([first, second].toSorted(seasonOrder)).toEqual([first, second]);
  });

  it("does not tell a player from themselves", () => {
    expect(seasonOrder(describePlayer(A, 500), describePlayer(A, 500))).toBe(0);
  });
});

import { expect, it } from "vitest";

import { describeFinalPlaces } from "./final-season.ts";

const player = (nickname: string) => ({ nickname, avatar: null, frame: null });
const result = (accountId: string, place: number | null) => ({
  accountId,
  level: 3,
  xp: 450,
  place,
});
const former = (place: number) => ({ place, player: null, level: null, xp: null, isOwn: false });

it("keeps every place, and shows a deleted and a blocked player in the same way", () => {
  const entries = describeFinalPlaces({
    // The account on place 2 was deleted, with its result.
    results: [result("a", 1), result("c", 3), result("d", 4)],
    // The one on place 3 is blocked now.
    players: new Map([
      ["a", player("Ann")],
      ["d", player("Dan")],
    ]),
    last: 5,
    reader: "d",
  });
  expect(entries).toEqual([
    { place: 1, player: player("Ann"), level: 3, xp: 450, isOwn: false },
    former(2),
    former(3),
    { place: 4, player: player("Dan"), level: 3, xp: 450, isOwn: true },
    former(5),
  ]);
});

it("has nothing for a season without players", () => {
  expect(
    describeFinalPlaces({ results: [], players: new Map(), last: 0, reader: undefined }),
  ).toEqual([]);
});

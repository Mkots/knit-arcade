import { expect, it } from "vitest";

import { chooseTournaments } from "./tournaments.ts";

const NOW = Date.parse("2027-01-10T12:00:00.000Z");
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();
const create = (name: string, start: number, end: number) => ({
  id: name,
  name,
  games: [],
  startsAt: at(start),
  endsAt: at(end),
  entryBeads: 100,
});

it("shows at most four, the running ones by their end and then the next ones by their start", () => {
  const all = [
    create("next", 10, 500),
    create("ends last", -10, 300),
    create("over", -100, -1),
    create("over now", -100, 0),
    create("starts now", 0, 200),
    create("later", 20, 30),
    create("ends first", -10, 100),
  ];
  expect(chooseTournaments(all, NOW).map(({ name }) => name)).toEqual([
    "ends first",
    "starts now",
    "ends last",
    "next",
  ]);
  expect(chooseTournaments([], NOW)).toEqual([]);
});

import type { TournamentDocument } from "@knit-arcade/contracts";
import { describe, expect, it } from "vitest";

import { parseDocument } from "../administration/index.ts";
import { tournamentDefinitionSchema } from "./definition.ts";

const valid: TournamentDocument = {
  name: { en: "Winter Weekend" },
  description: null,
  picture: null,
  kind: "free",
  gameIds: ["meteor-rush", "memory-grid"],
  startsAt: "2027-02-06T10:00:00.000Z",
  endsAt: "2027-02-07T10:00:00.000Z",
  entryBeads: 100,
};

/** The broken rules, such as `entryBeads: not_in_list`. */
function findBroken(change: object): string[] {
  const parsed = parseDocument(tournamentDefinitionSchema, { ...valid, ...change });
  if (parsed.status === "valid") return [];
  return parsed.reasons.map(({ field, code }) => `${field}: ${code}`).toSorted();
}

// [test:tournaments/fr-001#1]
describe("An administrator publishes a tournament with four games and an entry of 75, and every broken rule is named", () => {
  it("together with all others", () => {
    expect(findBroken({ gameIds: ["a", "b", "c", "d"], entryBeads: 75 })).toEqual([
      "entryBeads: not_in_list",
      "gameIds: too_long",
    ]);
    expect(
      findBroken({
        name: { en: " " },
        gameIds: ["a", "b", "a", "b"],
        entryBeads: 0,
        endsAt: "2027-02-06T10:59:59.999Z",
        stake: 10,
      }),
    ).toEqual([
      "endsAt: wrong_length",
      "entryBeads: not_in_list",
      "gameIds.2: duplicate_game",
      "gameIds.3: duplicate_game",
      "gameIds: too_long",
      "name.en: too_short",
      "stake: unknown_field",
    ]);
  });

  it.each([
    [{ gameIds: [] }, "gameIds: too_short"],
    [{ gameIds: ["a", "a"] }, "gameIds.1: duplicate_game"],
    [{ entryBeads: undefined }, "entryBeads: required"],
    [{ startsAt: undefined }, "startsAt: required"],
    [{ kind: "monthly" }, "kind: not_in_list"],
    [{ name: { en: "x".repeat(41) } }, "name.en: too_long"],
    [{ description: { en: "x".repeat(1001) } }, "description.en: too_long"],
  ])("and alone, as with %j", (change, broken) => {
    expect(findBroken(change)).toEqual([broken]);
  });

  it.each([50, 100, 200])("while an entry of %i and up to three games are accepted", (beads) => {
    expect(findBroken({ entryBeads: beads, gameIds: ["a", "b", "c"] })).toEqual([]);
    expect(findBroken({ entryBeads: beads, gameIds: ["a"] })).toEqual([]);
  });
});

const checkWindow = (kind: string, startsAt: string, endsAt: string) =>
  findBroken({ kind, startsAt, endsAt });

// [test:tournaments/fr-002#1]
describe("Weekly and free tournaments are accepted with the right length only", () => {
  it.each([
    ["daily", "2027-02-28T00:00:00.000Z", "2027-03-01T00:00:00.000Z"],
    ["weekly", "2026-12-28T00:00:00.000Z", "2027-01-04T00:00:00.000Z"],
    ["free", "2027-02-06T10:15:00.000Z", "2027-02-06T11:15:00.000Z"],
    ["free", "2027-02-06T10:15:00.000Z", "2027-02-20T10:15:00.000Z"],
  ])("%s from %s to %s", (kind, startsAt, endsAt) => {
    expect(checkWindow(kind, startsAt, endsAt)).toEqual([]);
  });

  it.each([
    ["daily", "2027-02-01T01:00:00.000Z", "2027-02-02T01:00:00.000Z", "startsAt"],
    ["daily", "2027-02-01T00:00:00.000Z", "2027-02-01T23:59:59.999Z", "endsAt"],
    ["daily", "2027-02-01T00:00:00.000Z", "2027-02-03T00:00:00.000Z", "endsAt"],
    ["weekly", "2027-02-02T00:00:00.000Z", "2027-02-09T00:00:00.000Z", "startsAt"],
    ["weekly", "2027-02-01T00:00:00.000Z", "2027-02-07T00:00:00.000Z", "endsAt"],
    ["free", "2027-02-06T10:15:00.000Z", "2027-02-06T11:14:59.999Z", "endsAt"],
    ["free", "2027-02-06T10:15:00.000Z", "2027-02-20T10:15:00.001Z", "endsAt"],
    ["free", "2027-02-06T10:15:00.000Z", "2027-02-06T09:15:00.000Z", "endsAt"],
  ])("but not %s from %s to %s", (kind, startsAt, endsAt, field) => {
    expect(checkWindow(kind, startsAt, endsAt)).toEqual([`${field}: wrong_length`]);
  });
});

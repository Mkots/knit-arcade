import { checkProperty, timeLimit } from "@knit-arcade/properties";
import {
  array,
  constantFrom,
  integer,
  record,
  shuffledSubarray,
  uniqueArray,
  uuid,
} from "fast-check";
import { describe, expect, it } from "vitest";

import { addAttempts, type Attempt, type Entrant, rankEntrants } from "./ranking.ts";

const at = (minute: number) => new Date(Date.UTC(2027, 1, 1, 12, minute));
const attempt = (accountId: string, performance: number, minute = 0): Attempt => ({
  accountId,
  performance,
  chargedAt: at(minute),
});
const enter = (accountId: string, minute = 0, entryId = `entry-${accountId}`): Entrant => ({
  entryId,
  accountId,
  enteredAt: at(minute),
});

const meteorRush = (score: number) => Math.floor((score * 1000) / 2400);

// [test:tournaments/fr-008#1]
it("Attempts in two games are converted and then added", () => {
  // Meteor Rush with 600 and 700 points, and Memory Grid with 610. The points alone would come to 1910.
  const attempts = [
    attempt("c", meteorRush(600)),
    attempt("c", meteorRush(700)),
    attempt("c", 610),
  ];
  expect(addAttempts(attempts).get("c")).toMatchObject({ score: 1151, attempts: 3 });
  expect(rankEntrants([enter("c")], attempts)).toEqual([
    { accountId: "c", place: 1, score: 1151, attempts: 3 },
  ]);
});

const orderOf = (entrants: readonly Entrant[], attempts: readonly Attempt[]) =>
  rankEntrants(entrants, attempts).map(({ accountId }) => accountId);

// [test:tournaments/fr-009#1]
describe("Participants with equal scores get different places", () => {
  it("by the higher score first", () => {
    const attempts = [attempt("a", 500), attempt("a", 1), attempt("b", 500)];
    expect(orderOf([enter("b"), enter("a")], attempts)).toEqual(["a", "b"]);
  });

  it("then by fewer attempts", () => {
    const attempts = [attempt("a", 250, 1), attempt("a", 250, 2), attempt("b", 500, 9)];
    expect(orderOf([enter("a"), enter("b")], attempts)).toEqual(["b", "a"]);
  });

  it("then by the earlier charge of the last attempt, whatever the first one was", () => {
    const attempts = [
      attempt("a", 250, 8),
      attempt("a", 250, 1),
      attempt("b", 250, 7),
      attempt("b", 250, 2),
    ];
    expect(orderOf([enter("a"), enter("b")], attempts)).toEqual(["b", "a"]);
  });

  it("then by the earlier entry, and at last by its identifier", () => {
    const attempts = [attempt("a", 500), attempt("b", 500), attempt("c", 500)];
    const entrants = [enter("a", 5), enter("b", 4, "2"), enter("c", 4, "1")];
    expect(orderOf(entrants, attempts)).toEqual(["c", "b", "a"]);
  });

  it("and nobody without an attempt has one, but an attempt of 0 counts", () => {
    expect(rankEntrants([enter("a"), enter("b")], [attempt("b", 0)])).toEqual([
      { accountId: "b", place: 1, score: 0, attempts: 1 },
    ]);
  });

  it(
    "in whatever order the attempts and the entries arrive",
    { timeout: timeLimit(20_000) },
    async () => {
      const players = uniqueArray(uuid(), { minLength: 2, maxLength: 6 });
      // Few values, so that many of them are equal.
      const arbitrary = players.chain((ids) =>
        record({
          ids: shuffledSubarray(ids, { minLength: ids.length }),
          minutes: array(integer({ min: 0, max: 2 }), { minLength: 6, maxLength: 6 }),
          attempts: array(
            record({
              accountId: constantFrom(...ids),
              performance: constantFrom(0, 500, 1000),
              minute: integer({ min: 0, max: 2 }),
            }),
            { maxLength: 20 },
          ).chain((all) =>
            record({
              first: shuffledSubarray(all, { minLength: all.length }),
              second: shuffledSubarray(all, { minLength: all.length }),
            }),
          ),
        }),
      );
      await checkProperty("one order", { arbitrary }, ({ ids, minutes, attempts }) => {
        const entrants = ids.map((id, index) => enter(id, minutes[index]));
        const read = (all: typeof attempts.first) =>
          all.map(({ accountId, performance, minute }) => attempt(accountId, performance, minute));
        const places = rankEntrants(entrants, read(attempts.first));
        expect(rankEntrants(entrants.toReversed(), read(attempts.second))).toEqual(places);
        expect(places.map(({ place }) => place)).toEqual(places.map((_, index) => index + 1));
        expect(places).toHaveLength(new Set(attempts.first.map(({ accountId }) => accountId)).size);
      });
    },
  );
});

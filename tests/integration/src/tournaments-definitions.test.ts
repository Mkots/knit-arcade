import { randomUUID } from "node:crypto";

import { hasOpenTournaments, openTournaments, tournamentNames } from "@knit-arcade/api/tournaments";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { SECOND } from "./game-sessions/fixture.ts";
import {
  describeTournament,
  HOUR,
  MEMORY,
  METEOR,
  startTournaments,
  type TestTournaments,
} from "./tournament-fixtures.ts";

let platform: TestTournaments;
beforeAll(async () => {
  platform = await startTournaments();
});
afterAll(() => platform[Symbol.asyncDispose]());

const later = (instant: string, milliseconds: number) =>
  new Date(Date.parse(instant) + milliseconds).toISOString();

/** Accepted, or the reasons such as `endsAt not_changeable`. */
async function publish(id: string, version: number, document: object | null): Promise<string[]> {
  const result = await platform.publish(id, version, document);
  if (result.status === "accepted") return ["accepted"];
  if (result.status !== "refused") return [result.status];
  return result.reasons.map(({ field, code }) => `${field} ${code}`);
}

// [test:tournaments/fr-002-past#1]
it("Publish at 09:00 a daily tournament that began at 00:00 of the same day", async () => {
  const id = randomUUID();
  platform.clock.moveTo(new Date("2027-01-05T09:00:00.000Z"));
  const describeDay = (day: number) =>
    describeTournament(platform.clock(), {
      kind: "daily",
      startsAt: `2027-01-0${day}T00:00:00.000Z`,
      endsAt: `2027-01-0${day + 1}T00:00:00.000Z`,
    });
  expect(await publish(id, 1, describeDay(5))).toEqual(["startsAt starts_in_the_past"]);
  expect((await platform.request("GET", `/v1/tournaments/${id}`)).status).toBe(404);

  expect(await publish(id, 1, describeDay(6))).toEqual(["accepted"]);
  expect(await platform.readPage(id)).toMatchObject({ state: "scheduled", kind: "daily" });
  // Without a person, it runs from its first instant on.
  platform.clock.moveTo(new Date("2027-01-06T00:00:00.000Z"));
  expect(await platform.readPage(id)).toMatchObject({
    state: "running",
    standings: { places: [] },
  });
  // The window did not change, so it does not have to begin later.
  expect(await publish(id, 2, { ...describeDay(6), name: { en: "Mild Day" } })).toEqual([
    "accepted",
  ]);
  expect(await platform.readPage(id)).toMatchObject({ name: "Mild Day" });
});

describe("A definition", () => {
  it("is refused with each game that is not published, and with a window that begins now", async () => {
    const id = randomUUID();
    const document = describeTournament(platform.clock());
    const unknown = { ...document, gameIds: ["tetris", METEOR, "chess"] };
    expect(await publish(id, 1, unknown)).toEqual([
      "gameIds.0 unknown_reference",
      "gameIds.2 unknown_reference",
    ]);
    const now = platform.clock().toISOString();
    expect(await publish(id, 1, { ...document, startsAt: now })).toEqual([
      "startsAt starts_in_the_past",
    ]);
    expect(await publish(id, 1, document)).toEqual(["accepted"]);
    expect(await publish(id, 2, null)).toEqual([" withdrawal_not_possible"]);
  });

  it("is what the names in a wallet, the targets of banners and the end of a season come from", async () => {
    const name = { en: "Lookup" };
    const id = await platform.open({ name });
    const { endsAt } = await platform.readPage(id);
    const end = new Date(endsAt);
    const { database, clock } = platform;
    const unknown = randomUUID();
    expect(await openTournaments(database, [id, unknown], clock())).toEqual(new Set([id]));
    expect(await openTournaments(database, [], clock())).toEqual(new Set());
    expect(await openTournaments(database, [id], end)).toEqual(new Set());

    await platform.module.close();
    const before = new Date(end.getTime() - 1);
    expect(await hasOpenTournaments(database, { endedUntil: before })).toBe(false);
    expect(await hasOpenTournaments(database, { endedUntil: end })).toBe(true);
    clock.moveTo(end);
    await platform.module.close();
    expect(await hasOpenTournaments(database, { endedUntil: end })).toBe(false);
    expect(await tournamentNames(database, [id, unknown])).toEqual(new Map([[id, name]]));
    expect(await tournamentNames(database, [])).toEqual(new Map());
  });
});

// [test:tournaments/fr-003#1]
describe("The end of a tournament with one entry is changed", () => {
  it("and refused, as every other rule, while texts and the picture may change", async () => {
    const { clock } = platform;
    const document = describeTournament(clock());
    const id = randomUUID();
    await publish(id, 1, document);
    clock.moveBy(60 * SECOND);
    // Before the first entry, everything may still change.
    const longer = { ...document, endsAt: later(document.endsAt, HOUR) };
    expect(await publish(id, 2, { ...document, entryBeads: 50 })).toEqual(["accepted"]);
    await platform.createEntrants(id, 1, 50);
    const accepted = { ...document, entryBeads: 50 };

    expect(await publish(id, 3, { ...longer, entryBeads: 50 })).toEqual(["endsAt not_changeable"]);
    const everything = {
      ...longer,
      kind: "weekly",
      gameIds: [MEMORY, METEOR],
      startsAt: "2027-02-01T00:00:00.000Z",
      endsAt: "2027-02-08T00:00:00.000Z",
      entryBeads: 200,
    };
    expect((await publish(id, 3, everything)).toSorted()).toEqual([
      "endsAt not_changeable",
      "entryBeads not_changeable",
      "gameIds not_changeable",
      "kind not_changeable",
      "startsAt not_changeable",
    ]);
    expect(await platform.readPage(id)).toMatchObject({
      endsAt: document.endsAt,
      entryBeads: 50,
      name: "Winter Weekend",
    });

    const texts = {
      name: { en: "Spring Weekend" },
      description: { en: "Warmer." },
      picture: {
        path: "public/cms/spring.webp",
        type: "image/webp",
        width: 800,
        height: 600,
        bytes: 48_213,
        alt: { en: "A lamb" },
      },
    };
    expect(await publish(id, 3, { ...accepted, ...texts })).toEqual(["accepted"]);
    expect(await platform.readPage(id)).toMatchObject({
      name: "Spring Weekend",
      description: "Warmer.",
      picture: { url: "https://assets.example/media/public/cms/spring.webp", alt: "A lamb" },
      poolBeads: 50,
    });
  });

  it("and refused with everything else after it was cancelled", async () => {
    const document = describeTournament(platform.clock());
    const id = randomUUID();
    await publish(id, 1, document);
    await platform.cancelTournament(id);
    expect(await publish(id, 2, { ...document, name: { en: "Again" } })).toEqual([
      " not_changeable",
    ]);
  });
});

const prepare = async () => {
  const document = describeTournament(platform.clock());
  const id = randomUUID();
  await publish(id, 1, document);
  platform.clock.moveBy(60 * SECOND);
  const player = await platform.createEligible();
  const change = { ...document, endsAt: later(document.endsAt, HOUR), entryBeads: 200 };
  return { id, player, change, release: await platform.holdTournament(id) };
};

// [test:tournaments/fr-003-race#1]
describe("The first entry and a change of the end arrive at the same time", () => {
  it("and a window that has begun stays as the player saw it", async () => {
    const { id, player, change, release } = await prepare();
    const changing = platform.publish(id, 2, change);
    await platform.untilWaiting(1);
    const entering = platform.enter(player, id);
    await platform.untilWaiting(2);
    await release();
    expect((await changing).status).toBe("refused");
    expect((await entering).status).toBe(201);
  });

  it("and a change that is in force before the entry has a price that the player did not confirm", async () => {
    const { id, player, change, release } = await prepare();
    const { endsAt } = await platform.readPage(id);
    const changing = platform.publish(id, 2, { ...change, endsAt });
    await platform.untilWaiting(1);
    const entering = platform.enter(player, id);
    await platform.untilWaiting(2);
    await release();
    expect((await changing).status).toBe("accepted");
    expect(await entering).toMatchObject({ status: 409, code: "price_changed" });
    expect((await platform.balances(player)).beads).toBe(1000);
  });

  it("and a change after the entry is refused", async () => {
    const { id, player, change, release } = await prepare();
    const { endsAt } = await platform.readPage(id);
    const entering = platform.enter(player, id);
    await platform.untilWaiting(1);
    const changing = platform.publish(id, 2, { ...change, endsAt });
    await platform.untilWaiting(2);
    await release();
    expect((await entering).status).toBe(201);
    expect(await changing).toMatchObject({
      status: "refused",
      reasons: [{ field: "entryBeads", code: "not_changeable" }],
    });
    expect(await platform.readPage(id)).toMatchObject({ entryBeads: 100, poolBeads: 100 });
  });
});

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startTournaments, type TestTournaments } from "./tournament-fixtures.ts";

let platform: TestTournaments;
beforeAll(async () => {
  platform = await startTournaments();
});
afterAll(() => platform[Symbol.asyncDispose]());

const beadsOf = async (player: string) => (await platform.balances(player)).beads;

// [test:tournaments/fr-004#1]
describe("A player with 4 settled paid sessions tries to enter", () => {
  it("and learns that one more is needed, without paying anything", async () => {
    const id = await platform.open();
    const player = await platform.createEligible(1000, 4);
    expect(await platform.readPage(id, player)).toMatchObject({
      entered: false,
      eligibility: { allowed: false, reason: "not_enough_sessions", missingSessions: 1 },
    });
    expect(await platform.enter(player, id)).toEqual({
      status: 409,
      isRepetition: false,
      code: "not_enough_sessions",
      details: { missingSessions: 1 },
    });
    expect(await beadsOf(player)).toBe(1000);
    expect(await platform.readPage(id)).toMatchObject({ participants: 0, poolBeads: 0 });
  });

  it("and is allowed to after the fifth", async () => {
    const id = await platform.open();
    const player = await platform.createEligible();
    expect(await platform.readPage(id, player)).toMatchObject({
      eligibility: { allowed: true, reason: null, missingSessions: 0 },
    });
    expect((await platform.enter(player, id)).status).toBe(201);
  });

  it("as a blocked player, as a guest, or for a tournament that does not exist", async () => {
    const id = await platform.open();
    const blocked = await platform.createEligible();
    await platform.block(blocked);
    expect(await platform.enter(blocked, id)).toMatchObject({
      status: 403,
      code: "account_blocked",
    });
    expect(await beadsOf(blocked)).toBe(1000);
    expect(await platform.enter(undefined, id)).toMatchObject({
      status: 401,
      code: "sign_in_required",
    });
    const player = await platform.createEligible();
    for (const unknown of [randomUUID(), "winter"]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
      expect(await platform.enter(player, unknown)).toMatchObject({
        status: 404,
        code: "not_found",
      });
    }
  });

  it("without a key or a price", async () => {
    const id = await platform.open();
    const player = await platform.createEligible();
    const path = `/v1/tournaments/${id}/entry`;
    const withoutKey = { player, body: { confirmedEntryBeads: 100 } };
    expect((await platform.request("POST", path, withoutKey)).status).toBe(400);
    const withoutPrice = { player, key: randomUUID(), body: {} };
    expect((await platform.request("POST", path, withoutPrice)).status).toBe(400);
  });
});

// [test:tournaments/fr-004-end#1]
it("Enter at the exact instant of the end", async () => {
  const id = await platform.schedule();
  const { startsAt, endsAt } = await platform.readPage(id);
  const [early, first, last, late] = [
    await platform.createEligible(),
    await platform.createEligible(),
    await platform.createEligible(),
    await platform.createEligible(),
  ];
  const enterAt = (player: string, instant: string, offset: number) => {
    platform.clock.moveTo(new Date(Date.parse(instant) + offset));
    return platform.enter(player, id);
  };
  const refused = { status: 409, code: "tournament_not_running" };
  expect(await enterAt(early, startsAt, -1)).toMatchObject(refused);
  expect((await enterAt(first, startsAt, 0)).status).toBe(201);
  expect((await enterAt(last, endsAt, -1)).status).toBe(201);
  expect(await enterAt(late, endsAt, 0)).toMatchObject(refused);
  expect(await beadsOf(late)).toBe(1000);
  expect(await platform.readPage(id, late)).toMatchObject({
    state: "closing",
    participants: 2,
    eligibility: { allowed: false, reason: "tournament_not_running" },
  });
});

// [test:tournaments/fr-004-off#1]
it("Enter while an administrator has switched entries off", async () => {
  const id = await platform.open();
  const [participant] = await platform.createEntrants(id, 1);
  const player = await platform.createEligible();
  await platform.switchTo("closed", "tournament_entries");
  try {
    expect(await platform.enter(player, id)).toMatchObject({ status: 503, code: "part_closed" });
    expect(await platform.readPage(id, player)).toMatchObject({
      eligibility: { allowed: false, reason: "part_closed" },
    });
    expect(await beadsOf(player)).toBe(1000);
    // Participants go on.
    await platform.play(participant ?? "", id, 500);
    expect(await platform.readPage(id, participant)).toMatchObject({ mine: { score: 500 } });
  } finally {
    await platform.switchTo("open", "tournament_entries");
  }
  expect((await platform.enter(player, id)).status).toBe(201);
});

// [test:tournaments/fr-005#1]
describe("A player pays the entry and is a participant", () => {
  it("with one debit and one row, whatever is repeated", async () => {
    const id = await platform.open();
    const player = await platform.createEligible(300);
    const key = randomUUID();
    const enteredAt = platform.clock().toISOString();
    const entry = { tournamentId: id, enteredAt, paidBeads: 100, balanceBeads: 200 };
    expect(await platform.enter(player, id, { key })).toEqual({
      status: 201,
      isRepetition: false,
      entry,
    });
    expect(await platform.readPool(id)).toBe(100);
    expect(await platform.readPage(id, player)).toMatchObject({
      participants: 1,
      poolBeads: 100,
      entered: true,
      mine: { enteredAt, paidBeads: 100, returned: false, score: 0, attempts: 0, place: null },
      eligibility: { allowed: false, reason: null, missingSessions: 0 },
    });

    platform.clock.moveBy(1000);
    for (const repeated of [key, randomUUID()]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
      expect(await platform.enter(player, id, { key: repeated })).toEqual({
        status: 200,
        isRepetition: true,
        entry,
      });
    }
    // Also after the end, because the entry exists.
    await platform.moveToEnd(id);
    expect((await platform.enter(player, id, { key })).status).toBe(200);
    const entries = (await platform.readLedger(player)).filter(
      ({ kind }) => kind === "tournament_entry",
    );
    expect(entries).toMatchObject([{ amount: -100, balance: 200 }]);
  });

  it("but not with too few beads", async () => {
    const id = await platform.open();
    const player = await platform.createEligible(99);
    expect(await platform.readPage(id, player)).toMatchObject({
      eligibility: { allowed: false, reason: "insufficient_balance" },
    });
    expect(await platform.enter(player, id)).toMatchObject({
      status: 409,
      code: "insufficient_balance",
    });
    expect(await beadsOf(player)).toBe(99);
    expect(await platform.readPage(id, player)).toMatchObject({ participants: 0, mine: null });
  });

  it("and not with a key that belongs to another entry or price", async () => {
    const [id, other] = [await platform.open(), await platform.open()];
    const player = await platform.createEligible();
    const key = randomUUID();
    await platform.enter(player, id, { key });
    const conflict = { status: 409, code: "idempotency_conflict" };
    expect(await platform.enter(player, other, { key })).toMatchObject(conflict);
    expect(await platform.enter(player, id, { key, price: 50 })).toMatchObject(conflict);
    expect(await beadsOf(player)).toBe(900);
  });
});

// [test:tournaments/fr-005-tabs#1]
it("Confirm the same entry in two tabs at the same time", async () => {
  const id = await platform.open();
  const player = await platform.createEligible();
  const answers = await Promise.all(Array.from({ length: 20 }, () => platform.enter(player, id)));
  expect(answers.filter(({ status }) => status === 201)).toHaveLength(1);
  expect(answers.filter(({ status }) => status === 200)).toHaveLength(19);
  expect(await beadsOf(player)).toBe(900);
  expect(await platform.readPage(id)).toMatchObject({ participants: 1, poolBeads: 100 });
});

// [test:tournaments/fr-020-price#1]
it("Confirm an entry of 50 after the price was changed to 100", async () => {
  const id = await platform.open();
  const player = await platform.createEligible();
  expect(await platform.enter(player, id, { price: 50 })).toMatchObject({
    status: 409,
    code: "price_changed",
  });
  expect(await beadsOf(player)).toBe(1000);
  expect(await platform.enter(player, id, { price: 100 })).toMatchObject({
    status: 201,
    entry: { paidBeads: 100 },
  });
});

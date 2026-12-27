import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startTournaments, type TestTournaments } from "./tournament-fixtures.ts";

let platform: TestTournaments;
beforeAll(async () => {
  platform = await startTournaments();
});
afterAll(() => platform[Symbol.asyncDispose]());

const beadsOf = async (player: string) => (await platform.balances(player)).beads;

// [test:tournaments/fr-017#1]
describe("An administrator cancels a running tournament with 10 entries", () => {
  it("and everybody gets the entry back, while sessions stay as they are", async () => {
    const id = await platform.open();
    const players = await platform.createEntrants(id, 10);
    const [first = "", second = "", third = ""] = players;
    await platform.play(first, id, 500);
    const { id: open, server } = await platform.begin(second, id, { stake: 20 });
    const before = await Promise.all(players.map(beadsOf));

    expect(await platform.cancelTournament(id)).toEqual({ status: "done", returnedEntries: 10 });
    expect(await Promise.all(players.map(beadsOf))).toEqual(before.map((beads) => beads + 100));
    expect(await platform.readPool(id)).toBe(0);
    expect(await platform.readPage(id, first)).toMatchObject({
      state: "cancelled",
      cancelReason: "administrator",
      poolBeads: 0,
      participants: 10,
      mine: { returned: true, score: 500, attempts: 1, place: null },
      eligibility: { allowed: false },
    });

    // The open session goes on and is settled with its payout, but without a tournament.
    const waiting = await beadsOf(second);
    expect((await server.result({ performance: 720 })).status).toBe(200);
    const session = await platform.readSession(second, open);
    expect(session).toMatchObject({ state: "settled", effects: { tournament: null } });
    expect(await beadsOf(second)).toBeGreaterThan(waiting);
    expect(await platform.readPage(id, second)).toMatchObject({ mine: { attempts: 0 } });

    expect(await platform.enter(await platform.createEligible(), id)).toMatchObject({
      code: "tournament_not_running",
    });
    expect((await platform.ask(third, { tournamentId: id })).status).toBe(409);
    expect(await platform.cancelTournament(id)).toEqual({
      status: "refused",
      code: "tournament_is_over",
    });
    await platform.moveToEnd(id);
    await platform.module.close();
    expect(await platform.readReports(id)).toEqual([]);
    expect(await platform.readPayouts(id)).toHaveLength(10);
  });

  it("or one that has not begun, or one that does not exist", async () => {
    const id = await platform.schedule();
    expect(await platform.cancelTournament(id)).toEqual({ status: "done", returnedEntries: 0 });
    const unknown = "01941f2e-7a10-7c3e-9b52-0f6f5f0c1a77";
    expect(await platform.cancelTournament(unknown)).toEqual({
      status: "refused",
      code: "not_found",
    });
  });

  it("and returns an entry that is being paid at the same time", async () => {
    const id = await platform.open();
    const [first = ""] = await platform.createEntrants(id, 1);
    const late = await platform.createEligible();
    // The entry has the tournament and waits for its wallet, so the cancelling has not seen it.
    const release = await platform.holdWallet(late);
    const entering = platform.enter(late, id);
    await platform.untilWaiting(1);
    const cancelling = platform.cancelTournament(id);
    await platform.untilWaiting(2);
    await release();
    expect((await entering).status).toBe(201);
    expect(await cancelling).toEqual({ status: "done", returnedEntries: 2 });
    expect([await beadsOf(first), await beadsOf(late)]).toEqual([1000, 1000]);
    expect(await platform.readPool(id)).toBe(0);
  });
});

const prepare = async () => {
  const id = await platform.open();
  const players = await platform.createEntrants(id, 3);
  for (const player of players) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
    await platform.play(player, id, 500);
  }
  await platform.moveToEnd(id);
  return { id, players };
};

// [test:tournaments/fr-017-race#1]
describe("An administrator cancels while the finalization runs", () => {
  it("and is refused, if the finalization was first", async () => {
    const { id, players } = await prepare();
    // The last wallet that a prize needs is taken, so the finalization has every lock before it.
    const release = await platform.holdWallet(players.toSorted().at(-1) ?? "");
    const closing = platform.module.close();
    await platform.untilWaiting(1);
    const cancelling = platform.cancelTournament(id);
    await platform.untilWaiting(2);
    await release();
    await closing;
    expect(await cancelling).toEqual({ status: "refused", code: "tournament_is_over" });
    expect(await platform.readPage(id)).toMatchObject({ state: "finalized" });
    expect((await platform.readPayouts(id)).map(({ kind }) => kind)).toEqual([
      "tournament_prize",
      "tournament_prize",
      "tournament_prize",
    ]);
  });

  it("or wins completely, if it was first", async () => {
    const { id, players } = await prepare();
    const release = await platform.holdWallet(players.toSorted().at(-1) ?? "");
    const cancelling = platform.cancelTournament(id);
    await platform.untilWaiting(1);
    const closing = platform.module.close();
    await platform.untilWaiting(2);
    await release();
    expect(await cancelling).toEqual({ status: "done", returnedEntries: 3 });
    await closing;
    expect(await platform.readPage(id)).toMatchObject({ cancelReason: "administrator" });
    expect(await platform.readResults(id)).toEqual([]);
    expect(await platform.readReports(id)).toEqual([]);
    expect(await platform.readPool(id)).toBe(0);
  });
});

// [test:tournaments/fr-017-deleted#1]
it("A participant deletes the account and the tournament is cancelled", async () => {
  const id = await platform.open();
  const [gone = "", other = ""] = await platform.createEntrants(id, 2);
  await platform.deleteAccount(gone);
  expect(await platform.cancelTournament(id)).toEqual({ status: "done", returnedEntries: 1 });
  expect(await beadsOf(other)).toBe(1000);
  expect(
    (await platform.readPayouts(id)).toSorted((one, two) => (one.kind < two.kind ? -1 : 1)),
  ).toEqual([
    { kind: "escrow_forfeit", accountId: null, amount: 100 },
    { kind: "tournament_refund", accountId: other, amount: 100 },
  ]);
  expect(await platform.readPool(id)).toBe(0);
});

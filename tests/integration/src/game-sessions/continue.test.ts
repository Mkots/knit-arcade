import { randomUUID } from "node:crypto";

import { boughtContinueSchema } from "@knit-arcade/contracts";
import { ticketPublicKeysSchema, verifyTicket } from "@knit-arcade/game-tickets";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { readCode } from "../identity/start-identity.ts";
import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
afterAll(() => platform[Symbol.asyncDispose]());

const offerIn = async (answer: Promise<{ readonly body: unknown }>) => (await answer).body;

describe("A continue", () => {
  // [test:game-sessions/fr-010#1]
  it("is bought once for half of the stake, and the same session goes on", async () => {
    const { player, id, server } = await platform.startPlaying({ stake: 20 });
    expect(await offerIn(server.askForOffer(1))).toEqual({
      leaseSeconds: 60,
      offer: { number: 1, buySeconds: 30, holdSeconds: 35 },
    });
    expect((await platform.readSession(player, id)).offer).toEqual({
      number: 1,
      price: 10,
      expiresAt: new Date(platform.clock().getTime() + 30 * SECOND).toISOString(),
    });
    platform.clock.moveBy(30 * SECOND - 1);
    const key = randomUUID();
    const answers = await Promise.all([1, 2].map(() => platform.buyContinue(player, id, 1, key)));
    expect(new Set(answers.map(({ status }) => status))).toEqual(new Set([200, 201]));
    const [bought] = answers.map(({ body }) => boughtContinueSchema.parse(body));
    expect(bought?.session).toMatchObject({
      id,
      state: "active",
      offer: null,
      continues: [{ number: 1, price: 10, state: "bought" }],
    });
    const publicKeys = ticketPublicKeysSchema.parse(platform.ticketKeys);
    const check = verifyTicket(bought?.continueTicket ?? "", { publicKeys, now: platform.clock() });
    expect(check).toMatchObject({
      status: "valid",
      claims: { sid: id, purpose: "continue", continue: 1 },
    });
    expect((await platform.balances(player)).beads).toBe(970);

    const changed = await platform.buyContinue(player, id, 2, key);
    expect([changed.status, readCode(changed)]).toEqual([409, "idempotency_conflict"]);
    const second = await platform.buyContinue(player, id, 1);
    expect([second.status, readCode(second)]).toEqual([409, "no_offer"]);
    expect((await platform.balances(player)).beads).toBe(970);
  });

  it("can be bought twice in a session, and never a third time", async () => {
    const { player, id, server } = await platform.startPlaying();
    for (const number of [1, 2] as const) {
      await server.askForOffer(number);
      expect((await platform.buyContinue(player, id, number)).status).toBe(201);
      expect(await offerIn(server.lease({ continuesApplied: number }))).toMatchObject({
        offer: null,
      });
    }
    expect(await offerIn(server.askForOffer(2, { continuesApplied: 2 }))).toMatchObject({
      offer: null,
    });
    const answer = await platform.buyContinue(player, id, 2);
    expect(readCode(answer)).toBe("no_offer");
    expect((await platform.balances(player)).beads).toBe(900);
    await server.result({ continuesApplied: 2 });
    expect((await platform.readSession(player, id)).result).toMatchObject({
      spend: 100,
      payout: 54,
    });
  });

  it("is not sold without an offer, after 30 seconds, or for another number", async () => {
    const { player, id, server } = await platform.startPlaying();
    const refuse = async (number: number, code = "no_offer") => {
      const answer = await platform.buyContinue(player, id, number);
      expect([answer.status, readCode(answer)]).toEqual([409, code]);
      expect((await platform.balances(player)).beads).toBe(950);
    };
    await refuse(1);
    await server.askForOffer(1);
    await refuse(2);
    platform.clock.moveBy(20 * SECOND);
    // Asking again does not extend the offer.
    expect(await offerIn(server.askForOffer(1))).toMatchObject({
      offer: { number: 1, buySeconds: 10, holdSeconds: 15 },
    });
    platform.clock.moveBy(10 * SECOND);
    await refuse(1);
    await server.result();
    const answer = await platform.buyContinue(player, id, 1);
    expect([answer.status, readCode(answer)]).toEqual([409, "session_closed"]);
  });

  it("is over when the game goes on without a purchase", async () => {
    const { player, id, server } = await platform.startPlaying();
    await server.askForOffer(1);
    await server.lease();
    expect(await platform.readSession(player, id)).toMatchObject({ state: "active", offer: null });
    expect(readCode(await platform.buyContinue(player, id, 1))).toBe("no_offer");
  });

  it("keeps its offer when an older sign of life arrives late", async () => {
    const { player, id, server } = await platform.startPlaying();
    await server.askForOffer(1, { sequence: 9 });
    platform.clock.moveBy(5 * SECOND);
    expect(await offerIn(server.lease({ sequence: 8 }))).toEqual({ leaseSeconds: 60, offer: null });
    expect((await platform.readSession(player, id)).state).toBe("awaiting_continue");
  });

  // [test:game-sessions/fr-010-balance#1]
  it("is refused if the balance is too small, and stays offered", async () => {
    const { player, id, server } = await platform.startPlaying({ stake: 20 }, 29);
    await server.askForOffer(1);
    const before = await platform.readSession(player, id);
    const answer = await platform.buyContinue(player, id, 1);
    expect([answer.status, readCode(answer)]).toEqual([409, "insufficient_balance"]);
    expect(await platform.readSession(player, id)).toEqual(before);
    expect((await platform.balances(player)).beads).toBe(9);
  });

  // [test:game-sessions/fr-010-late#1]
  it("is offered up to 780 seconds after the charge, and not later", async () => {
    for (const [seconds, isOffered] of [
      [780, true],
      [781, false],
    ] as const) {
      const { player, id, server } = await platform.startPlaying();
      platform.clock.moveBy(seconds * SECOND);
      const offer = isOffered ? { number: 1, buySeconds: 30, holdSeconds: 35 } : null;
      expect(await offerIn(server.askForOffer(1))).toMatchObject({ offer });
      const state = isOffered ? "awaiting_continue" : "active";
      expect((await platform.readSession(player, id)).state).toBe(state);
      expect((await platform.buyContinue(player, id, 1)).status).toBe(isOffered ? 201 : 409);
    }
  });

  // [test:game-sessions/fr-010-renewal#1]
  it("keeps its offer for the ticket when a renewal arrives between the purchase and the ticket", async () => {
    const { player, id, server } = await platform.startPlaying();
    await server.askForOffer(1);
    platform.clock.moveBy(28 * SECOND);
    await platform.buyContinue(player, id, 1);
    expect(await offerIn(server.askForOffer(1))).toMatchObject({
      offer: { number: 1, buySeconds: 2, holdSeconds: 7 },
    });
    platform.clock.moveBy(10 * SECOND);
    expect(await offerIn(server.askForOffer(1))).toMatchObject({
      offer: { number: 1, buySeconds: 0, holdSeconds: 0 },
    });
    expect(await offerIn(server.lease({ continuesApplied: 1 }))).toMatchObject({ offer: null });
    expect((await platform.readSession(player, id)).continues).toEqual([
      { number: 1, price: 25, state: "applied" },
    ]);
    expect(await offerIn(server.askForOffer(2))).toMatchObject({ offer: { number: 2 } });
  });
});

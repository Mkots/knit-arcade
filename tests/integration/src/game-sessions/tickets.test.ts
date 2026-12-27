import { randomUUID } from "node:crypto";

import { gameSessionTicketsSchema, openGameSessionsSchema } from "@knit-arcade/contracts";
import { type TicketClaims, ticketPublicKeysSchema, verifyTicket } from "@knit-arcade/game-tickets";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { readCode } from "../identity/start-identity.ts";
import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
afterAll(() => platform[Symbol.asyncDispose]());

const askForTickets = (player: string | undefined, id: string) =>
  platform.request(
    "POST",
    `/v1/game-sessions/${id}/ticket`,
    player === undefined ? {} : { player },
  );

function read(ticket: string | null): TicketClaims {
  const publicKeys = ticketPublicKeysSchema.parse(platform.ticketKeys);
  const check = verifyTicket(ticket ?? "", { publicKeys, now: platform.clock() });
  if (check.status !== "valid") throw new Error(`The ticket is ${check.status}`);
  return check.claims;
}

async function getTickets(player: string, id: string) {
  const { status, body } = await askForTickets(player, id);
  expect(status).toBe(200);
  const { ticket, continueTicket } = gameSessionTicketsSchema.parse(body);
  return { ticket: read(ticket), continueTicket: continueTicket && read(continueTicket) };
}

describe("The player of an open session", () => {
  // [test:game-sessions/fr-007#1]
  it("gets tickets for exactly this session in every browser, without a charge", async () => {
    const { player, id } = await platform.startCharged();
    const server = platform.createServer(id);
    const { ticket } = await getTickets(player, id);
    const instant = Math.floor(platform.clock().getTime() / 1000);
    // Nothing else is in it, in particular nothing about the player or value.
    expect(ticket).toEqual({
      v: 1,
      aud: "game-server",
      sid: id,
      gid: "meteor-rush",
      mod: "meteor-rush",
      major: 1,
      mode: "paid",
      purpose: "start",
      iat: instant,
      exp: instant + 60,
      jti: expect.any(String),
    });

    await server.start();
    const open = await platform.request("GET", "/v1/game-sessions?state=open", { player });
    expect(openGameSessionsSchema.parse(open.body).sessions).toMatchObject([
      { id, state: "active", manifest: { id: "meteor-rush", protocolVersions: [1] } },
    ]);
    const resumed = await getTickets(player, id);
    expect(resumed).toMatchObject({ ticket: { purpose: "resume" }, continueTicket: null });
    expect(resumed.ticket.jti).not.toBe((await getTickets(player, id)).ticket.jti);

    await server.askForOffer(1);
    expect((await getTickets(player, id)).continueTicket).toBeNull();
    await platform.buyContinue(player, id, 1);
    expect(await getTickets(player, id)).toMatchObject({
      ticket: { purpose: "resume" },
      continueTicket: { purpose: "continue", continue: 1 },
    });
    await server.lease({ continuesApplied: 1 });
    expect((await getTickets(player, id)).continueTicket).toBeNull();
    expect((await platform.balances(player)).beads).toBe(925);

    await server.result({ continuesApplied: 1 });
    const closed = await askForTickets(player, id);
    expect([closed.status, readCode(closed)]).toEqual([409, "session_closed"]);
  });

  it("is the only one who gets them", async () => {
    const { player, id } = await platform.startCharged();
    const stranger = await platform.createPlayer();
    for (const answer of [
      await askForTickets(stranger, id),
      await askForTickets(player, randomUUID()),
    ]) {
      expect([answer.status, readCode(answer)]).toEqual([404, "not_found"]);
    }
    expect((await askForTickets(undefined, id)).status).toBe(401);
    await platform.block(player);
    expect(readCode(await askForTickets(player, id))).toBe("account_blocked");
  });

  it("opens the version of the game that was in force at the charge, also after it was changed or hidden", async () => {
    const { player, id } = await platform.startPlaying();
    const { manifest } = await platform.readSession(player, id);
    await platform.publishGame("meteor-rush", {
      state: "hidden",
      entryUrl: "https://games.example/meteor-rush/2/",
      title: { en: "Meteor Rush 2" },
    });
    platform.clock.moveBy(5 * SECOND);
    const session = await platform.readSession(player, id);
    expect(session.manifest).toEqual(manifest);
    expect(session.game.title).toBe("Meteor Rush 2");
    await platform.showGame();
  });
});

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { readCode } from "../identity/start-identity.ts";
import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
beforeEach(() => platform.clock.moveBy(3600 * SECOND));
afterAll(() => platform[Symbol.asyncDispose]());

const readRow = (id: string) =>
  platform.database
    .selectFrom("platform.game_session")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirstOrThrow();

describe("The first report of a start", () => {
  // [test:game-sessions/fr-008#1]
  it("binds the session to its instance, and every report of another one is refused", async () => {
    const { player, id } = await platform.startCharged();
    const [server, other] = [platform.createServer(id), platform.createServer(id)];
    platform.clock.moveBy(5 * SECOND);
    const answer = await server.start();
    expect(answer.body).toEqual({
      remainingSeconds: 865,
      offerSeconds: 775,
      leaseSeconds: 60,
      renewEverySeconds: 10,
      disconnectSeconds: 60,
      maxContinues: 2,
    });
    const before = await readRow(id);
    expect(before).toMatchObject({
      state: "active",
      instance_id: server.instanceId,
      module_version: "1.4.2",
      started_at: platform.clock(),
    });

    platform.clock.moveBy(SECOND);
    for (const report of [other.start, other.lease, other.result, other.failure]) {
      const refused = await report();
      expect([refused.status, readCode(refused)]).toEqual([409, "wrong_instance"]);
    }
    expect(await readRow(id)).toEqual(before);
    expect(await platform.readRefused(id)).toEqual([
      "start: wrong_instance",
      "lease: wrong_instance",
      "result: wrong_instance",
      "failure: wrong_instance",
    ]);
    expect((await platform.readSession(player, id)).state).toBe("active");
  });

  it("can be repeated by the same instance with the present times", async () => {
    const { id, server } = await platform.startPlaying();
    const { started_at: startedAt } = await readRow(id);
    platform.clock.moveBy(30 * SECOND);
    const answer = await server.start();
    expect([answer.status, answer.body]).toEqual([
      200,
      expect.objectContaining({ remainingSeconds: 840, offerSeconds: 750, leaseSeconds: 60 }),
    ]);
    expect(await readRow(id)).toMatchObject({
      started_at: startedAt,
      lease_until: new Date(platform.clock().getTime() + 60 * SECOND),
    });
  });

  it("is accepted after more than 120 seconds, as long as nothing was returned", async () => {
    const { id } = await platform.startCharged();
    platform.clock.moveBy(200 * SECOND);
    expect((await platform.createServer(id).start()).status).toBe(200);
  });
});

describe("A sign of life", () => {
  it("keeps the session for 60 seconds from its arrival, and never beyond 900 after the charge", async () => {
    const { id, server } = await platform.startPlaying();
    const { charged_at: chargedAt } = await readRow(id);
    for (const [seconds, leaseSeconds] of [
      [10, 60],
      [840, 60],
      [841, 59],
      [895, 5],
      [905, 0],
    ] as const) {
      platform.clock.moveTo(new Date(chargedAt.getTime() + seconds * SECOND));
      const { body } = await server.lease();
      expect(body).toEqual({ leaseSeconds, offer: null });
      const until = chargedAt.getTime() + Math.min(seconds + 60, 900) * SECOND;
      expect((await readRow(id)).lease_until).toEqual(new Date(until));
    }
  });

  it("is refused before the start", async () => {
    const { id } = await platform.startCharged();
    const server = platform.createServer(id);
    for (const report of [server.lease, server.result, server.failure]) {
      const answer = await report();
      expect([answer.status, readCode(answer)]).toEqual([409, "not_started"]);
    }
  });
});

describe("A report", () => {
  it("needs the credential of the Game Server", async () => {
    const { id } = await platform.startCharged();
    const body = { instanceId: randomUUID(), moduleVersion: "1.0.0" };
    for (const credential of ["", "wrong"]) {
      const answer = await platform.report(id, "start", body, credential);
      expect([answer.status, readCode(answer)]).toEqual([401, "invalid_credential"]);
    }
    expect((await readRow(id)).state).toBe("charged");
  });

  it("needs a known session, the form of the contract, and at most 8 KB", async () => {
    const { id } = await platform.startCharged();
    const body = { instanceId: randomUUID(), moduleVersion: "1.0.0" };
    for (const unknown of [randomUUID(), "none"]) {
      const answer = await platform.report(unknown, "start", body);
      expect([answer.status, readCode(answer)]).toEqual([404, "not_found"]);
    }
    const wrong = [
      { ...body, moduleVersion: "one" },
      "no JSON",
      { ...body, more: "x".repeat(9000) },
    ];
    for (const report of wrong) {
      const answer = await platform.report(id, "start", report);
      expect([answer.status, readCode(answer)]).toEqual([400, "invalid_request"]);
    }
    expect((await readRow(id)).state).toBe("charged");
    expect((await platform.report(id, "start", { ...body, more: 1 })).status).toBe(200);
  });
});

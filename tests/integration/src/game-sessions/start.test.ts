import { randomUUID } from "node:crypto";

import { startedGameSessionSchema } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { readCode, readDetails } from "../identity/start-identity.ts";
import { startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
afterAll(() => platform[Symbol.asyncDispose]());

const countSessions = async (player: string): Promise<number> => {
  const rows = await platform.database
    .selectFrom("platform.game_session")
    .select("id")
    .where("account_id", "=", player)
    .execute();
  return rows.length;
};
const readStakes = async (player: string) =>
  (await platform.readLedger(player)).filter(({ kind }) => kind === "session_stake");

describe("A start", () => {
  // [test:game-sessions/fr-001#1]
  it.each([10, 20, 50, 100])(
    "charges exactly the stake of %i and creates one session",
    async (stake) => {
      const player = await platform.createPlayer();
      const { session, ticket } = await platform.start(player, { stake });
      expect(session).toMatchObject({ state: "charged", stake, startedAt: null, result: null });
      expect(session.chargedAt).toBe(platform.clock().toISOString());
      expect(ticket).not.toBeNull();
      expect(await platform.readLedger(player)).toMatchObject([
        { kind: "starting_grant" },
        {
          kind: "session_stake",
          key: `session:${session.id}:stake`,
          amount: -stake,
          balance: 1000 - stake,
        },
      ]);
      expect(await countSessions(player)).toBe(1);
    },
  );

  it("may take the last bead", async () => {
    const player = await platform.createPlayerWith(50);
    await platform.start(player);
    expect((await platform.balances(player)).beads).toBe(0);
  });

  // [test:game-sessions/fr-001-refused#1]
  it.each([30, 0, -10, 10.5, "50", null])("is refused for a stake of %s", async (stake) => {
    const player = await platform.createPlayer();
    const answer = await platform.ask(player, { stake });
    expect([answer.status, readCode(answer)]).toEqual([400, "invalid_request"]);
    expect((await platform.balances(player)).beads).toBe(1000);
    expect(await countSessions(player)).toBe(0);
  });

  // [test:game-sessions/fr-001-balance#1]
  it("is refused if the balance is below the stake", async () => {
    const player = await platform.createPlayerWith(40);
    const answer = await platform.ask(player);
    expect([answer.status, readCode(answer)]).toEqual([409, "insufficient_balance"]);
    expect((await platform.balances(player)).beads).toBe(40);
    expect(await countSessions(player)).toBe(0);
  });
});

describe("A repeated start", () => {
  // [test:game-sessions/fr-002#1]
  it("finds the session of the first one, also when it is sent three times at once", async () => {
    const player = await platform.createPlayer();
    const key = randomUUID();
    const answers = await Promise.all([1, 2, 3].map(() => platform.ask(player, {}, key)));
    expect(answers.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(answers.filter(({ status }) => status === 200)).toHaveLength(2);
    const ids = answers.map(({ body }) => startedGameSessionSchema.parse(body).session.id);
    expect(new Set(ids).size).toBe(1);
    expect(await readStakes(player)).toHaveLength(1);

    // Its present state, and no ticket after its end.
    const [id = ""] = ids;
    const server = platform.createServer(id);
    await server.start();
    await server.result();
    const late = await platform.ask(player, {}, key);
    expect(late.status).toBe(200);
    expect(late.headers.get("idempotent-replay")).toBe("true");
    expect(late.body).toMatchObject({ session: { id, state: "settled" }, ticket: null });
    expect(await readStakes(player)).toHaveLength(1);
  });

  // [test:game-sessions/fr-002-conflict#1]
  it("is refused with other content", async () => {
    const player = await platform.createPlayer();
    const key = randomUUID();
    await platform.ask(player, { stake: 10 }, key);
    for (const change of [
      { stake: 20 },
      { stake: 10, tournamentId: randomUUID() },
      { stake: 10, gameId: "other" },
    ]) {
      const answer = await platform.ask(player, change, key);
      expect([answer.status, readCode(answer)]).toEqual([409, "idempotency_conflict"]);
    }
    expect((await platform.balances(player)).beads).toBe(990);
  });

  it("can use its key again after it was refused", async () => {
    const player = await platform.createPlayer();
    const key = randomUUID();
    expect((await platform.ask(player, { gameId: "unknown" }, key)).status).toBe(409);
    expect((await platform.ask(player, {}, key)).status).toBe(201);
  });
});

// [test:game-sessions/fr-003#1]
describe("Two starts of one player at the same instant", () => {
  it("create one session, and the other one is led to it", async () => {
    const player = await platform.createPlayer();
    // Both wait for the same lock, so they really meet.
    const letGo = await platform.holdAccount(player);
    const starts = [platform.ask(player), platform.ask(player, { stake: 100 })];
    await platform.untilWaiting(2);
    await letGo();
    const answers = await Promise.all(starts);
    const accepted = answers.find(({ status }) => status === 201);
    const refused = answers.find(({ status }) => status !== 201);
    if (accepted === undefined || refused === undefined) throw new Error("One start is expected");
    const { session } = startedGameSessionSchema.parse(accepted.body);
    expect([refused.status, readCode(refused)]).toEqual([409, "session_open"]);
    expect(readDetails(refused)).toEqual({ sessionId: session.id, gameId: "meteor-rush" });
    expect((await platform.balances(player)).beads).toBe(1000 - session.stake);
    expect(await countSessions(player)).toBe(1);
  });
});

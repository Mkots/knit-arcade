import { randomUUID } from "node:crypto";

import { sessionsParticipant } from "@knit-arcade/api/game-sessions";
import { startValkey } from "@knit-arcade/test-services";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  findAccountId,
  PASSWORD,
  registerPlayer,
  startIdentity,
} from "../identity/start-identity.ts";
import { readCode } from "../identity/start-identity.ts";
import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

const exportSchema = z
  .object({ modules: z.object({ gameSessions: z.array(z.unknown()) }) })
  .transform(({ modules }) => modules);

let platform: TestSessions;
let valkey: Awaited<ReturnType<typeof startValkey>>;
let identity: Awaited<ReturnType<typeof startIdentity>>;
beforeAll(async () => {
  [platform, valkey] = await Promise.all([startSessions(), startValkey()]);
  // The routes for accounts, over the same database.
  identity = await startIdentity({
    stores: { databaseUrl: platform.url, valkey },
    participants: [platform.wallet.walletParticipant, sessionsParticipant],
  });
});
afterAll(async () => {
  await identity[Symbol.asyncDispose]();
  await Promise.all([platform[Symbol.asyncDispose](), valkey.stop()]);
});

async function register() {
  const { email, token } = await registerPlayer(identity);
  return { email, token, player: await findAccountId(platform.database, email) };
}

const remove = (token: string) =>
  identity.send("POST", "/v1/account/delete", { token, body: { currentPassword: PASSWORD } });

/** One session of each kind: settled with a continue, cancelled, and refunded. */
async function playEverything(player: string): Promise<string[]> {
  const settled = await platform.start(player);
  const server = platform.createServer(settled.session.id);
  await server.start();
  await server.askForOffer(1);
  await platform.buyContinue(player, settled.session.id, 1);
  await server.result({ continuesApplied: 1 });
  await server.lease();
  platform.clock.moveBy(SECOND);
  const cancelled = await platform.start(player, { stake: 10 });
  await platform.cancel(player, cancelled.session.id);
  platform.clock.moveBy(SECOND);
  const failed = await platform.start(player, { stake: 20 });
  const other = platform.createServer(failed.session.id);
  await other.start();
  await other.failure();
  return [settled, cancelled, failed].map(({ session }) => session.id);
}

describe("The account of a player", () => {
  // [test:game-sessions/fr-021#1]
  it("has all paid sessions in its export, and no refused reports", async () => {
    const { token, player } = await register();
    const ids = await playEverything(player);
    await (await platform.startPlaying()).server.result();
    const { body } = await identity.send("POST", "/v1/account/export", { token });
    const { gameSessions } = exportSchema.parse(body);
    expect(gameSessions).toMatchObject([
      { id: ids[2], state: "refunded", stake: 20, refund: { reason: "module_crash", amount: 20 } },
      { id: ids[1], state: "refunded", refund: { reason: "player_cancelled", amount: 10 } },
      {
        id: ids[0],
        gameId: "meteor-rush",
        state: "settled",
        continues: [{ number: 1, price: 25, state: "applied" }],
        result: { score: 1728, performance: 720, spend: 75, payout: 54 },
      },
    ]);
    expect(JSON.stringify(gameSessions)).not.toContain("session_closed");
  });

  it("can have more sessions in its export than a page has", async () => {
    const { token, player } = await register();
    for (let count = 0; count < 45; count += 1) {
      const { session } = await platform.start(player);
      await platform.cancel(player, session.id);
      platform.clock.moveBy(10 * SECOND);
    }
    const { body } = await identity.send("POST", "/v1/account/export", { token });
    expect(exportSchema.parse(body).gameSessions).toHaveLength(45);
  });

  // [test:game-sessions/fr-021-open#1]
  it("is not deleted while a session is open, and afterwards leaves its sessions without personal data", async () => {
    const { email, token, player } = await register();
    const { session } = await platform.start(player);
    const refused = await remove(token);
    expect([refused.status, readCode(refused)]).toEqual([409, "open_game_session"]);
    expect((await platform.balances(player)).beads).toBe(950);
    expect((await platform.readSession(player, session.id)).state).toBe("charged");

    await platform.cancel(player, session.id);
    expect((await remove(token)).status).toBeLessThan(300);
    const rows = await platform.database
      .selectFrom("platform.game_session")
      .selectAll()
      .where("account_id", "=", player)
      .execute();
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(email.split("@")[0]);
    expect(readCode(await platform.ask(player, {}, randomUUID()))).toBe("sign_in_required");
  });
});

import { expect, it } from "vitest";

import { SECOND } from "./fixture.ts";
import { startWithGameServer } from "./real-server.ts";

const SESSIONS = 20;

// [test:game-sessions/sc-001#1]
it("The Game Server is killed with 20 running sessions, and every balance is the one before the start", async () => {
  await using real = await startWithGameServer();
  const { platform } = real;
  const games = [];
  while (games.length < SESSIONS) games.push(await real.play());
  // Each game has sent a sign of life after its start.
  await expect
    .poll(
      async () => {
        const rows = await platform.database
          .selectFrom("platform.game_session")
          .select("id")
          .where("lease_sequence", ">", 0)
          .execute();
        return rows.length;
      },
      { timeout: 30_000 },
    )
    .toBe(SESSIONS);
  platform.clock.moveTo(new Date());
  await platform.sweep();
  await real.kill();
  for (const { player } of games) expect((await platform.balances(player)).beads).toBe(950);

  const { last } = await platform.database
    .selectFrom("platform.game_session")
    .select((select) => select.fn.max("lease_until").as("last"))
    .executeTakeFirstOrThrow();
  if (last === null) throw new Error("No session has a lease");
  const limit = last.getTime() + 15 * SECOND;
  await platform.passTime(limit - platform.clock().getTime());
  for (const { player, id } of games) {
    expect((await platform.balances(player)).beads).toBe(1000);
    const session = await platform.readSession(player, id);
    expect(session.refund).toEqual({ reason: "lease_expired", amount: 50 });
    expect(Date.parse(session.endedAt ?? "")).toBeLessThanOrEqual(limit);
  }
});

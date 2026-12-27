import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
afterAll(() => platform[Symbol.asyncDispose]());

const readContinues = async (player: string) =>
  (await platform.readLedger(player))
    .filter(({ kind }) => kind === "continue_refund")
    .map(({ amount }) => amount);

describe("A bought continue that the game did not apply", () => {
  // [test:game-sessions/fr-011#1]
  it("is returned with the settlement, and is not part of the spend", async () => {
    const { player, id, server } = await platform.startPlaying({ stake: 20 });
    await server.askForOffer(1);
    await platform.buyContinue(player, id, 1);
    // The ticket came too late, so the Game Server has ended the game.
    await server.result({ continuesApplied: 0, performance: 0 });
    expect(await platform.readSession(player, id)).toMatchObject({
      continues: [{ number: 1, price: 10, state: "returned" }],
      result: { spend: 20, payout: 0, returned: 10 },
    });
    expect(await readContinues(player)).toEqual([10]);
    expect(await platform.balances(player)).toEqual({ beads: 980, stitches: 20 });
  });

  it("is returned alone if an earlier one was applied", async () => {
    const { player, id, server } = await platform.startPlaying();
    await server.askForOffer(1);
    await platform.buyContinue(player, id, 1);
    await server.askForOffer(2);
    await platform.buyContinue(player, id, 2);
    await server.result({ continuesApplied: 1, performance: 0 });
    expect(await platform.readSession(player, id)).toMatchObject({
      continues: [{ state: "applied" }, { state: "returned" }],
      result: { spend: 75, returned: 25 },
    });
    expect(await platform.balances(player)).toEqual({ beads: 925, stitches: 75 });
  });

  it("is returned even if a sign of life named it as applied, because the result decides", async () => {
    const { player, id, server } = await platform.startPlaying();
    await server.askForOffer(1);
    await platform.buyContinue(player, id, 1);
    await server.lease({ continuesApplied: 1 });
    await server.result({ continuesApplied: 0 });
    expect(await readContinues(player)).toEqual([25]);
  });
});

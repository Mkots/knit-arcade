import { boughtContinueSchema } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { PlayClient } from "../game-server/play-client.ts";
import { startWithGameServer } from "./real-server.ts";

let real: Awaited<ReturnType<typeof startWithGameServer>>;
beforeAll(async () => {
  real = await startWithGameServer();
});
afterAll(() => real[Symbol.asyncDispose]());

/** The state of a session once the reports of the Game Server have arrived. */
const untilState = (player: string, id: string, state: string) =>
  expect.poll(async () => (await real.platform.readSession(player, id)).state).toBe(state);

/** Adds ten with each command, the most that the counter game accepts, and returns the next free number. */
function addTens(page: PlayClient, first: number, times: number): number {
  for (let seq = first; seq < first + times; seq += 1)
    page.command(seq, { kind: "add", amount: 10 });
  return first + times;
}

describe("With the real Game Server", () => {
  it("a player pays, wins, and gets the payout", async () => {
    const { platform } = real;
    const { player, id, page } = await real.play();
    expect((await platform.readSession(player, id)).state).toBe("active");
    expect((await platform.balances(player)).beads).toBe(950);
    addTens(page, 1, 10);
    expect(await page.waitFor("ended")).toMatchObject({ outcome: "completed", performance: 1000 });
    await untilState(player, id, "settled");
    expect(await platform.readSession(player, id)).toMatchObject({
      result: { outcome: "completed", score: 100, performance: 1000, spend: 50, payout: 75 },
    });
    expect(await platform.balances(player)).toEqual({ beads: 1025, stitches: 50 });
  });

  it("a defeated player buys a continue and wins the same session", async () => {
    const { platform } = real;
    const { player, id, page } = await real.play();
    const defeat = addTens(page, 1, 4);
    page.command(defeat, { kind: "lose" });
    expect(await page.waitFor("continue_offered")).toMatchObject({ number: 1, continuesLeft: 2 });
    await untilState(player, id, "awaiting_continue");
    platform.clock.moveTo(new Date());
    const { body } = await platform.buyContinue(player, id, 1);
    const { continueTicket } = boughtContinueSchema.parse(body);
    page.send({ type: "continue", ticket: continueTicket });
    expect(await page.waitFor("continued")).toMatchObject({ number: 1 });
    addTens(page, defeat + 1, 6);
    await untilState(player, id, "settled");
    expect(await platform.readSession(player, id)).toMatchObject({
      continues: [{ number: 1, state: "applied" }],
      result: { outcome: "completed", spend: 75, payout: 75, returned: 0 },
    });
    expect(await platform.balances(player)).toEqual({ beads: 1000, stitches: 75 });
  });

  it("a player who ends the game keeps the score so far", async () => {
    const { player, id, page } = await real.play();
    addTens(page, 1, 2);
    await page.waitFor("ack", ({ seq }) => seq === 2);
    page.send({ type: "exit" });
    await untilState(player, id, "settled");
    const { result } = await real.platform.readSession(player, id);
    expect(result).toMatchObject({ outcome: "abandoned", performance: 200, payout: 15 });
  });

  it("a game that breaks is refunded at once", async () => {
    const { player, id, page } = await real.play();
    page.command(1, { kind: "throw" });
    await untilState(player, id, "refunded");
    const { refund } = await real.platform.readSession(player, id);
    expect(refund).toEqual({ reason: "module_crash", amount: 50 });
    expect((await real.platform.balances(player)).beads).toBe(1000);
  });
});

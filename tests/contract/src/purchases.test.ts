import type { PurchaseResult } from "@knit-arcade/game-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  expectNames,
  openRunningFrame,
  proceed,
  standInForPlatform,
  standInForPlayer,
  welcome,
} from "./play-stand-ins.ts";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const DEFEAT = { type: "ended", outcome: "defeated", score: 12, performance: 300 } as const;
const offer = (number: 1 | 2 = 1) =>
  ({
    type: "continue_offered",
    number,
    continuesLeft: number === 1 ? 2 : 1,
    expiresInMs: 30_000,
  }) as const;

/** A paid session, with a game that asks for purchases. */
async function openShop(fields: Parameters<typeof welcome>[0] = {}) {
  const platform = standInForPlatform();
  const player = standInForPlayer();
  const frame = await openRunningFrame(platform, fields, player.confirm);
  const { game, server } = frame;
  return {
    ...frame,
    platform,
    player,
    /** Asks, and returns what was answered so far. */
    request: async (kind: "continue" | "extra_attempt") => {
      const answers: PurchaseResult[] = [];
      if (game.purchases === undefined) throw new Error("The game may not ask for purchases");
      void game.purchases.request(kind).then((answer) => answers.push(answer));
      await proceed();
      return answers;
    },
    tell: async (message: Parameters<ReturnType<typeof server.newest>["send"]>[0]) => {
      server.newest().send(message);
      await proceed();
    },
  };
}

const declined = (reason: string) => [{ status: "declined", reason }];
const COMPLETED = [{ status: "completed" }];

describe("A continue", () => {
  // [test:game-integration/fr-012#1]
  it("is bought once, and the same session goes on", async () => {
    const shop = await openShop();
    expect(await shop.request("continue")).toEqual(declined("not_available"));
    await shop.tell(offer());
    const answers = await shop.request("continue");
    await shop.player.decide(true);
    expect(answers).toEqual(COMPLETED);
    expect(shop.server.connections).toHaveLength(1);
    expect(shop.server.newest().messages().at(-1)).toEqual({
      type: "continue",
      ticket: "ticket-bought",
    });
    await shop.tell({ type: "continued", number: 1 });
    await shop.tell({ type: "state", serverSeq: 9, ack: 0, view: { floor: 2 } });
    expect(shop.state()).toEqual({ status: "active" });
    expect(shop.events().at(-1)).toEqual(["play.state", { lastSeq: 0, view: { floor: 2 } }]);
    expect(await shop.request("continue")).toEqual(declined("not_available"));
    expect(shop.platform.buy).toHaveBeenCalledOnce();
    expect(shop.platform.begin).toHaveBeenCalledOnce();
  });

  // [test:game-integration/fr-012-expired#1]
  it("is not bought if its offer ends while the player is asked", async () => {
    const shop = await openShop();
    await shop.tell(offer());
    await proceed(10_000);
    const answers = await shop.request("continue");
    await proceed(19_000);
    expect(answers).toEqual([]);
    const { signal } = shop.player.confirm.mock.calls[0]?.[0] ?? {};
    expect(signal?.aborted).toBe(false);
    await proceed(1000);
    expect(signal?.aborted).toBe(true);
    expect(answers).toEqual(declined("expired"));
    // An answer to a question that is gone means nothing.
    await shop.player.decide(true);
    expect(shop.platform.buy).not.toHaveBeenCalled();
  });

  it("is not bought if the session ends while the player is asked", async () => {
    const shop = await openShop();
    await shop.tell(offer());
    const answers = await shop.request("continue");
    await shop.tell(DEFEAT);
    expect(answers).toEqual(declined("expired"));
    await shop.player.decide(true);
    expect(shop.platform.buy).not.toHaveBeenCalled();
  });

  // [test:game-integration/fr-012-reload#1]
  it("that was paid before the page was loaded again is applied without a question", async () => {
    const platform = standInForPlatform();
    platform.begin.mockResolvedValueOnce({
      status: "open",
      ticket: "ticket-resume",
      continueTicket: "ticket-paid",
    });
    const player = standInForPlayer();
    const { number, continuesLeft, expiresInMs } = offer();
    const open = { number, continuesLeft, expiresInMs };
    const frame = await openRunningFrame(
      platform,
      { resumed: true, phase: "awaiting_continue", offer: open },
      player.confirm,
    );
    expect(frame.server.newest().messages().at(-1)).toEqual({
      type: "continue",
      ticket: "ticket-paid",
    });
    expect(player.confirm).not.toHaveBeenCalled();
    expect(platform.buy).not.toHaveBeenCalled();
  });

  it("waits until the platform knows about the offer as well", async () => {
    const shop = await openShop();
    await shop.tell(offer());
    shop.platform.quote.mockResolvedValueOnce({ status: "pending" });
    await shop.request("continue");
    expect(shop.player.confirm).not.toHaveBeenCalled();
    await proceed(500);
    expect(shop.player.confirm).toHaveBeenCalledOnce();
  });
});

describe("An extra attempt", () => {
  // [test:game-integration/fr-013#1]
  it("begins a new session in the same frame", async () => {
    const shop = await openShop();
    expect(await shop.request("extra_attempt")).toEqual(declined("not_available"));
    await shop.tell(DEFEAT);
    const answers = await shop.request("extra_attempt");
    await shop.player.decide(true);
    expect(answers).toEqual(COMPLETED);
    expect(shop.server.connections).toHaveLength(2);
    expect(shop.server.newest().messages()).toEqual([
      {
        type: "hello",
        gameId: "sandbox",
        clientVersion: "1.2.0",
        mode: "paid",
        ticket: "ticket-bought",
      },
    ]);
    await shop.tell(welcome());
    expectNames(shop.events(), [
      "play.started",
      "play.state",
      "play.ended",
      "play.started",
      "play.state",
    ]);
    // The first way to a paid session was not taken again.
    expect(shop.platform.begin).toHaveBeenCalledOnce();
  });

  it("is given back if the visitor leaves before it begins", async () => {
    const shop = await openShop();
    await shop.tell(DEFEAT);
    await shop.request("extra_attempt");
    await shop.player.decide(true);
    shop.session.close();
    expect(shop.platform.cancel).toHaveBeenCalledOnce();
  });

  // [test:game-integration/fr-013-refused#1]
  it("is refused if the tournament has ended meanwhile, and no other session begins", async () => {
    const shop = await openShop();
    await shop.tell(DEFEAT);
    shop.platform.buy.mockResolvedValueOnce({ status: "declined", reason: "not_available" });
    const answers = await shop.request("extra_attempt");
    await shop.player.decide(true);
    expect(answers).toEqual(declined("not_available"));
    expect(shop.state()?.status).toBe("ended");
    expect(shop.server.connections).toHaveLength(1);
    expect(shop.platform.begin).toHaveBeenCalledOnce();
  });

  it("is not bought if nobody answers for 60 seconds", async () => {
    const shop = await openShop();
    await shop.tell(DEFEAT);
    const answers = await shop.request("extra_attempt");
    await proceed(59_900);
    expect(answers).toEqual([]);
    await proceed(100);
    expect(answers).toEqual(declined("expired"));
    expect(shop.platform.buy).not.toHaveBeenCalled();
  });

  it("is not available as long as the earlier session is not settled", async () => {
    const shop = await openShop();
    await shop.tell(DEFEAT);
    shop.platform.quote.mockResolvedValue({ status: "pending" });
    const answers = await shop.request("extra_attempt");
    await proceed(10_000);
    expect(answers).toEqual(declined("not_available"));
    expect(shop.player.confirm).not.toHaveBeenCalled();
  });
});

// [test:game-integration/fr-011-second#1]
it("A second request is refused while the player is asked, and so is one that the player has refused before", async () => {
  const shop = await openShop();
  await shop.tell(offer());
  const first = await shop.request("continue");
  expect(await shop.request("continue")).toEqual(declined("purchase_in_progress"));
  expect(await shop.request("extra_attempt")).toEqual(declined("purchase_in_progress"));
  expect(first).toEqual([]);
  expect(shop.player.confirm.mock.calls[0]?.[0].signal.aborted).toBe(false);

  await shop.player.decide(false);
  expect(first).toEqual(declined("cancelled"));
  expect(await shop.request("continue")).toEqual(declined("cancelled"));
  expect(shop.player.confirm).toHaveBeenCalledOnce();

  // The next offer is another occasion, and so is the end of the session.
  await shop.tell(offer(2));
  await shop.request("continue");
  expect(shop.player.confirm).toHaveBeenCalledTimes(2);
  await shop.player.decide(false);
  await shop.tell(DEFEAT);
  await shop.request("extra_attempt");
  expect(shop.player.confirm).toHaveBeenCalledTimes(3);
  await shop.player.decide(false);
  expect(await shop.request("extra_attempt")).toEqual(declined("cancelled"));
  expect(shop.player.confirm).toHaveBeenCalledTimes(3);
  expect(shop.platform.buy).not.toHaveBeenCalled();
});

// [test:game-integration/fr-014#1]
describe("A purchase that is not possible", () => {
  it.each(["insufficient_balance", "not_available", "sign_in_required", "unavailable"] as const)(
    "is declined with the reason %s of the platform",
    async (reason) => {
      const shop = await openShop();
      await shop.tell(DEFEAT);
      shop.platform.quote.mockResolvedValueOnce({ status: "declined", reason });
      expect(await shop.request("extra_attempt")).toEqual(declined(reason));
      shop.platform.buy.mockResolvedValueOnce({ status: "declined", reason });
      const answers = await shop.request("extra_attempt");
      await shop.player.decide(true);
      expect(answers).toEqual(declined(reason));
    },
  );

  it("is declined in a demo", async () => {
    const { game, server } = await openRunningFrame();
    server.newest().send(DEFEAT);
    await expect(game.purchases?.request("extra_attempt")).resolves.toEqual({
      status: "declined",
      reason: "sign_in_required",
    });
  });

  it("has its answer within 90 seconds, also if the platform is silent all the time", async () => {
    const shop = await openShop();
    await shop.tell(DEFEAT);
    shop.platform.buy.mockReturnValue(new Promise(() => {}));
    const answers = await shop.request("extra_attempt");
    await proceed(59_000);
    await shop.player.decide(true);
    await proceed(26_000);
    expect(answers).toEqual(declined("unavailable"));

    shop.platform.quote.mockReturnValue(new Promise(() => {}));
    const unread = await shop.request("extra_attempt");
    await proceed(10_000);
    expect(unread).toEqual(declined("unavailable"));
  });
});

// [test:game-integration/fr-014-lost#1]
it("A confirmed purchase without an answer is repeated with the same key", async () => {
  const shop = await openShop();
  await shop.tell(DEFEAT);
  shop.platform.buy
    .mockResolvedValueOnce({ status: "unanswered" })
    .mockReturnValueOnce(new Promise(() => {}));
  const answers = await shop.request("extra_attempt");
  await shop.player.decide(true);
  await proceed(1000);
  expect(shop.platform.buy).toHaveBeenCalledTimes(2);
  await proceed(5000 + 2000);
  expect(shop.platform.buy).toHaveBeenCalledTimes(3);
  expect(answers).toEqual(COMPLETED);
  const keys = shop.platform.buy.mock.calls.map(([key]) => key);
  expect(new Set(keys).size).toBe(1);
  expect(shop.player.confirm).toHaveBeenCalledOnce();

  // Another purchase has another key.
  await shop.tell(welcome());
  await shop.tell(DEFEAT);
  await shop.request("extra_attempt");
  await shop.player.decide(true);
  expect(shop.platform.buy.mock.calls.at(-1)?.[0]).not.toBe(keys[0]);
});

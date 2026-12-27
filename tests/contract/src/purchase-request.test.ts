import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  openRunningFrame,
  proceed,
  standInForPlatform,
  standInForPlayer,
} from "./play-stand-ins.ts";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

// [test:game-integration/fr-010#1]
describe("A request for a purchase", () => {
  it.each(["continue", "extra_attempt"] as const)(
    "charges nothing before the player has confirmed %s",
    async (kind) => {
      const platform = standInForPlatform();
      const player = standInForPlayer();
      const { game, server } = await openRunningFrame(platform, {}, player.confirm);
      const offer = { number: 1, continuesLeft: 2, expiresInMs: 30_000 } as const;
      server
        .newest()
        .send(
          kind === "continue"
            ? { type: "continue_offered", ...offer }
            : { type: "ended", outcome: "defeated", score: 12, performance: 300 },
        );
      await proceed();
      // A game cannot name a price.
      const request = game.purchases?.request(kind);
      await proceed(20_000);
      expect(player.confirm).toHaveBeenCalledExactlyOnceWith({
        kind,
        price: 25,
        balance: 950,
        signal: expect.any(AbortSignal),
      });
      expect(platform.buy).not.toHaveBeenCalled();

      await player.decide(true);
      expect(platform.buy).toHaveBeenCalledOnce();
      await expect(request).resolves.toEqual({ status: "completed" });
    },
  );

  it("charges nothing if the player has too few beads, whatever the answer is", async () => {
    const platform = standInForPlatform();
    platform.quote.mockResolvedValue({
      status: "offered",
      price: 25,
      balance: 24,
      buy: platform.buy,
    });
    const player = standInForPlayer();
    const { game, server } = await openRunningFrame(platform, {}, player.confirm);
    server.newest().send({ type: "ended", outcome: "defeated", score: 12, performance: 300 });
    const request = game.purchases?.request("extra_attempt");
    await proceed();
    await player.decide(true);
    await expect(request).resolves.toEqual({ status: "declined", reason: "insufficient_balance" });
    expect(platform.buy).not.toHaveBeenCalled();
  });
});

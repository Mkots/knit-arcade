import type { EventPayloads } from "@knit-arcade/game-protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  openRunningFrame,
  proceed,
  standInForPlatform,
  standInForPlayer,
} from "./play-stand-ins.ts";
import { connectSdk, exchange, request, startPlatform } from "./setup.ts";

/** What an answer of the platform may contain, and no game may ever get. */
const PRIVATE = {
  balance: 950,
  price: 25,
  payout: 54,
  ticket: "ticket-1",
  accountId: "account-1",
  gameSessionId: "session-of-the-platform",
  nickname: "WoollyFox1234",
  email: "fox@example.com",
};

// [test:game-integration/fr-019#1]
describe("An answer of the platform contains a balance, and the game gets the message without it", () => {
  it("in the results of its functions", async () => {
    const saved = {
      revision: 1,
      formatVersion: 1,
      document: { runs: 1 },
      savedAt: "2026-12-27T10:15:00.000Z",
    };
    const platform = startPlatform({
      capabilities: ["purchases", "storage", "progress"],
      functions: {
        methods: {
          "purchase.request": () => ({ ok: true, result: { status: "completed", ...PRIVATE } }),
          "storage.load": () => ({ ok: true, result: { ...saved, ...PRIVATE } }),
          "progress.list": async () => ({
            ok: true,
            result: { quests: [], achievements: [], ...PRIVATE },
          }),
        },
      },
    });
    await connectSdk(platform.windows, { capabilities: ["purchases", "storage", "progress"] });
    const answers = await exchange(
      platform,
      request({ id: "a1", method: "purchase.request", payload: { kind: "continue" } }),
      request({ id: "a2", method: "storage.load" }),
      request({ id: "a3", method: "progress.list" }),
    );
    expect(answers).toMatchObject([{ ok: true }, { ok: true }, { ok: true }]);
    expect(answers.map((answer) => Object(answer).result)).toEqual([
      { status: "completed" },
      saved,
      { quests: [], achievements: [] },
    ]);
  });

  it("in events", async () => {
    const platform = startPlatform({ capabilities: ["play"] });
    await connectSdk(platform.windows, { capabilities: ["play"] });
    const ended: EventPayloads["play.ended"] = {
      outcome: "completed",
      score: 12,
      performance: 720,
    };
    platform.connection.sendEvent("play.ended", { ...ended, ...PRIVATE });
    expect(platform.windows.game.received.at(-1)?.data).toMatchObject({
      name: "play.ended",
      payload: ended,
    });
    expect(Object(platform.windows.game.received.at(-1)?.data).payload).toEqual(ended);
  });
});

describe("A whole paid session with a purchase", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("tells the game no ticket, price or balance", async () => {
    const platform = standInForPlatform();
    const player = standInForPlayer();
    const frame = await openRunningFrame(platform, {}, player.confirm);
    const offer = { number: 1, continuesLeft: 2, expiresInMs: 30_000 } as const;
    frame.server.newest().send({ type: "continue_offered", ...offer });
    await proceed();
    const bought = frame.game.purchases?.request("continue");
    await proceed();
    await player.decide(true);
    await expect(bought).resolves.toEqual({ status: "completed" });
    const messages = JSON.stringify(frame.windows.game.received.map(({ data }) => data));
    // The random IDs of the messages can contain any digits, also those of the balance.
    const told = messages.replaceAll(/"[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}"/g, '"id"');
    expect(told).toContain('"id":"id"');
    expect(told).not.toMatch(/ticket|price|balance|950|"25"|:25\b/);
  });
});

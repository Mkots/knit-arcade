import { type ListProgress, type PaidSession, succeed } from "@knit-arcade/game-host";
import type { EventPayloads } from "@knit-arcade/game-protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PLATFORM_ORIGIN } from "./fake-windows.ts";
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

describe("The progress of a player", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const lists = {
    quests: [{ text: "Play twice", progress: 1, target: 2, completed: false }],
    achievements: [],
  };
  const openWithProgress = async (paid?: PaidSession) => {
    const listProgress = vi.fn<ListProgress>(async () => succeed(lists));
    const frame = await openRunningFrame(paid, {}, undefined, undefined, listProgress);
    return { ...frame, listProgress };
  };

  it("is read by the game of a paid session, which cannot send anything with the question", async () => {
    const frame = await openWithProgress(standInForPlatform());
    await expect(frame.game.progress?.list()).resolves.toEqual(lists);
    const question = request({ id: "a1", method: "progress.list", payload: lists });
    frame.windows.platformHandle.postMessage(question, PLATFORM_ORIGIN);
    await proceed();
    const answer = frame.windows.game.received.at(-1)?.data;
    expect(answer).toMatchObject({ correlationId: "a1", ok: true, result: lists });
    expect(frame.listProgress.mock.calls).toEqual([[], []]);
  });

  it("is empty in a demo, and nobody is asked for it", async () => {
    const { game, listProgress } = await openWithProgress();
    await expect(game.progress?.list()).resolves.toEqual({ quests: [], achievements: [] });
    expect(listProgress).not.toHaveBeenCalled();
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
    const told = JSON.stringify(frame.windows.game.received.map(({ data }) => data));
    // The balance as a whole number, because identifiers and instants can contain its digits.
    expect(told).not.toMatch(/ticket|price|balance|\b950\b|"25"|:25\b/);
  });
});

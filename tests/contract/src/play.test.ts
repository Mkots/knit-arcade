import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  expectNames,
  expectPlay,
  openFrame,
  openRunningFrame,
  proceed,
  standInForPlatform,
  welcome,
} from "./play-stand-ins.ts";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

// [test:game-integration/fr-003#1]
describe("the start of a paid session", () => {
  it("comes after the game is ready, with one charge", async () => {
    const platform = standInForPlatform();
    const frame = openFrame(platform);
    const play = expectPlay(await frame.load());
    await proceed(30_000);
    expect(platform.begin).not.toHaveBeenCalled();
    expect(frame.server.connections).toHaveLength(0);

    await play.ready("1.2.0");
    await proceed();
    expect(platform.begin).toHaveBeenCalledOnce();
    expect(frame.server.newest().messages()).toEqual([
      {
        type: "hello",
        gameId: "sandbox",
        clientVersion: "1.2.0",
        mode: "paid",
        ticket: "ticket-1",
      },
    ]);
    expect(frame.events()).toEqual([]);

    frame.server.newest().send(welcome());
    await proceed();
    expect(frame.events()).toEqual([
      ["play.started", { mode: "paid", resumed: false, remainingMs: 870_000 }],
      ["play.state", { lastSeq: 0, view: { floor: 1 } }],
    ]);
    expect(frame.states.map(({ status }) => status)).toEqual(["starting", "active"]);
  });

  it("shows why it was refused, keeps the game open, and can be tried again", async () => {
    const platform = standInForPlatform();
    platform.begin.mockResolvedValueOnce({ status: "refused", reason: "insufficient_balance" });
    const frame = openFrame(platform);
    await expectPlay(await frame.load()).ready("1.2.0");
    await proceed();
    expect(frame.state()).toEqual({
      status: "idle",
      reason: "insufficient_balance",
      canRetry: true,
    });
    expect(frame.events()).toEqual([]);
    expect(frame.server.connections).toHaveLength(0);

    frame.session.start();
    await proceed();
    expect(platform.begin).toHaveBeenCalledTimes(2);
    expect(frame.server.connections).toHaveLength(1);
  });

  it("shows the result of a session that has ended before the page was loaded again", async () => {
    const platform = standInForPlatform();
    platform.begin.mockResolvedValueOnce({ status: "ended" });
    const frame = openFrame(platform);
    await expectPlay(await frame.load()).ready("1.2.0");
    await proceed();
    expect(frame.state()).toEqual({ status: "ended", result: undefined });
    expect(frame.server.connections).toHaveLength(0);
  });

  it("waits without a charge while the Game Server has no place", async () => {
    const platform = standInForPlatform();
    const frame = openFrame(platform);
    await expectPlay(await frame.load()).ready("1.2.0");
    await proceed();
    frame.server.newest().bye("server_full");
    await proceed();
    expect(frame.state()).toEqual({ status: "idle", reason: "server_full", canRetry: true });
    expect(platform.cancel).not.toHaveBeenCalled();

    frame.session.start();
    await proceed();
    expect(platform.begin).toHaveBeenCalledOnce();
    expect(platform.renew).toHaveBeenCalledOnce();
    frame.session.close();
    expect(platform.cancel).toHaveBeenCalledOnce();
  });

  it("gives the stake back if the page is too old", async () => {
    const platform = standInForPlatform();
    const frame = openFrame(platform);
    await expectPlay(await frame.load()).ready("1.2.0");
    await proceed();
    frame.server.newest().bye("version_mismatch");
    await proceed();
    expect(platform.cancel).toHaveBeenCalledOnce();
    expect(frame.state()).toEqual({ status: "idle", reason: "outdated", canRetry: false });
  });

  it("gives the stake back if the visitor leaves before the platform has answered", async () => {
    const platform = standInForPlatform();
    const answer = Promise.withResolvers<Awaited<ReturnType<typeof platform.begin>>>();
    platform.begin.mockReturnValueOnce(answer.promise);
    const frame = openFrame(platform);
    await expectPlay(await frame.load()).ready("1.2.0");
    await proceed();
    frame.session.close();
    expect(platform.cancel).not.toHaveBeenCalled();
    answer.resolve({ status: "open", ticket: "late", continueTicket: null });
    await proceed();
    expect(platform.cancel).toHaveBeenCalledOnce();
    expect(frame.server.connections).toHaveLength(0);
  });
});

// [test:game-integration/fr-003-repeat#1]
it("starts one session, however often the game reports that it is ready", async () => {
  const platform = standInForPlatform();
  const frame = openFrame(platform);
  const play = expectPlay(await frame.load());
  await Promise.all([play.ready("1.2.0"), play.ready("1.2.0")]);
  await proceed();
  await play.ready("1.2.0");
  await proceed();
  frame.server.newest().send(welcome());
  await play.ready("1.2.0");
  await proceed();
  expect(platform.begin).toHaveBeenCalledOnce();
  expect(frame.server.connections).toHaveLength(1);
  expect(frame.events().map(([, payload]) => payload)).toEqual([
    { mode: "paid", resumed: false, remainingMs: 870_000 },
    { lastSeq: 0, view: { floor: 1 } },
    { mode: "paid", resumed: true, remainingMs: 870_000 },
    { lastSeq: 0, view: { floor: 1 } },
  ]);

  // A paid attempt always needs a purchase, so nothing starts after the end either.
  frame.server.newest().send({ type: "ended", outcome: "completed", score: 1, performance: 1 });
  await play.ready("1.2.0");
  frame.session.start();
  await proceed();
  expect(platform.begin).toHaveBeenCalledOnce();
  expect(frame.server.connections).toHaveLength(1);
});

// [test:game-integration/fr-004#1]
describe("a game that is connected without being ready", () => {
  it("is closed after 60 seconds, and nothing is charged", async () => {
    const platform = standInForPlatform();
    const frame = openFrame(platform);
    await frame.load();
    await proceed(59_999);
    expect(frame.states).toEqual([]);
    await proceed(1);
    expect(frame.states).toEqual([{ status: "closed", reason: "not_ready" }]);
    expect(platform.begin).not.toHaveBeenCalled();
    expect(platform.cancel).not.toHaveBeenCalled();
  });

  it("does not get more time by loading again", async () => {
    const frame = openFrame();
    await frame.load();
    await proceed(40_000);
    await frame.load();
    await proceed(20_000);
    expect(frame.state()).toEqual({ status: "closed", reason: "not_ready" });
  });

  it("may take its time once a session has begun", async () => {
    const { state } = await openRunningFrame();
    await proceed(15_000);
    expect(state()).toEqual({ status: "active" });
  });
});

/** A frame whose stake is charged, before the Game Server has answered. */
async function openCharged() {
  const platform = standInForPlatform();
  const frame = openFrame(platform);
  await expectPlay(await frame.load()).ready("1.2.0");
  await proceed();
  return { ...frame, platform };
}

// [test:game-integration/fr-003-unconfirmed#1]
describe("a charged session whose start is not confirmed", () => {
  it("begins with a new ticket and without another charge", async () => {
    const frame = await openCharged();
    frame.server.newest().bye("unavailable");
    await proceed();
    expect(frame.server.connections).toHaveLength(2);
    expect(frame.server.newest().messages()).toMatchObject([{ ticket: "ticket-2" }]);

    // The next pauses are 1, 2, 4 and then 5 seconds.
    for (const [index, pause] of [1000, 2000, 4000, 5000, 5000].entries()) {
      frame.server.newest().bye("unavailable");
      await proceed(pause - 1);
      expect(frame.server.connections).toHaveLength(index + 2);
      await proceed(1);
      expect(frame.server.connections).toHaveLength(index + 3);
    }
    expect(frame.state()).toEqual({ status: "starting" });

    frame.server.newest().send(welcome());
    await proceed();
    expectNames(frame.events(), ["play.started", "play.state"]);
    expect(frame.events()[0]?.[1]).toMatchObject({ resumed: false });
    expect(frame.platform.begin).toHaveBeenCalledOnce();
    // The time for the attempts is over, and does not end the session.
    await proceed(15_000);
    expect(frame.state()).toEqual({ status: "active" });
  });

  it("is given back after 60 seconds", async () => {
    const frame = await openCharged();
    for (let second = 0; second < 60; second += 1) {
      if (!frame.server.newest().isClosed()) frame.server.newest().bye("unavailable");
      expect(frame.platform.cancel).not.toHaveBeenCalled();
      await proceed(1000);
    }
    expect(frame.platform.cancel).toHaveBeenCalledOnce();
    expect(frame.state()).toEqual({ status: "idle", reason: "unconfirmed", canRetry: false });
    expect(frame.events()).toEqual([]);
    const { length } = frame.server.connections;
    await proceed(60_000);
    expect(frame.server.connections).toHaveLength(length);
  });

  it("waits for its refund if the platform had accepted the start", async () => {
    const frame = await openCharged();
    frame.platform.cancel.mockResolvedValueOnce("not_cancellable");
    frame.platform.renew.mockResolvedValue({ status: "unavailable" });
    frame.server.newest().bye("unavailable");
    await proceed(60_000);
    expect(frame.state()).toMatchObject({ status: "ended", result: { outcome: "failed" } });
  });

  it("gets one new ticket if the first one is refused", async () => {
    const frame = await openCharged();
    frame.server.newest().bye("ticket_expired");
    await proceed();
    expect(frame.server.connections).toHaveLength(2);
    frame.server.newest().bye("ticket_expired");
    await proceed();
    expect(frame.server.connections).toHaveLength(2);
    expect(frame.platform.cancel).toHaveBeenCalledOnce();
  });
});

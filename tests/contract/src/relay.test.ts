import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  expectNames,
  expectPlay,
  openRunningFrame,
  proceed,
  standInForPlatform,
  welcome,
} from "./play-stand-ins.ts";

const END = { outcome: "completed", score: 700, performance: 291 } as const;
const FAILED = { outcome: "failed", score: null, performance: null };

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

// [test:game-integration/fr-005#1]
describe("the relay", () => {
  it("passes commands and states on, unchanged and in their order", async () => {
    const { server, play, events } = await openRunningFrame(standInForPlatform());
    const commands = [
      { move: "left", nested: [1, { "a b": null }] },
      "text",
      0,
      null,
      { ünicode: "🧶" },
    ];
    for (const command of commands) await play.command(command).accepted;
    expect(server.newest().messages().slice(1)).toEqual(
      commands.map((body, index) => ({ type: "command", seq: index + 1, body })),
    );

    const views = [{ floor: 2, cells: [[1, 0]] }, [], "won", 0, null];
    for (const [index, view] of views.entries()) {
      server.newest().send({ type: "state", serverSeq: index + 2, ack: index + 1, view });
    }
    await proceed();
    expect(events().slice(2)).toEqual(
      views.map((view, index) => ["play.state", { lastSeq: index + 1, view }]),
    );
  });

  it("says that a command was handled only if no state says it", async () => {
    const { server, play, events } = await openRunningFrame(standInForPlatform());
    for (const index of [1, 2, 3]) void play.command({ index });
    await proceed();
    const connection = server.newest();
    connection.send({ type: "ack", seq: 1 });
    connection.send({ type: "state", serverSeq: 2, ack: 1, view: { floor: 2 } });
    connection.send({ type: "rejected", seq: 2, reason: "blocked_by_wall" });
    connection.send({ type: "ack", seq: 3 });
    await proceed(100);
    expect(events().slice(2)).toEqual([
      ["play.state", { lastSeq: 1, view: { floor: 2 } }],
      ["play.command_handled", { lastSeq: 2, refused: "blocked_by_wall" }],
      ["play.command_handled", { lastSeq: 3, refused: null }],
    ]);
  });

  it("leaves no gap for the Game Server, and tells the game its own numbers", async () => {
    const { server, play, events } = await openRunningFrame(standInForPlatform());
    await play.command({ index: 1 }).accepted;
    await expect(play.command("x".repeat(5000)).accepted).rejects.toMatchObject({
      code: "message_too_large",
    });
    const { seq, accepted } = play.command({ index: 3 });
    await accepted;
    expect(server.newest().messages().slice(1)).toMatchObject([{ seq: 1 }, { seq: 2 }]);
    server.newest().send({ type: "state", serverSeq: 2, ack: 2, view: {} });
    await proceed();
    expect(events().at(-1)).toEqual(["play.state", { lastSeq: seq, view: {} }]);
  });

  it("goes on behind a gap that the Game Server found", async () => {
    const { server, play, events } = await openRunningFrame(standInForPlatform());
    for (const index of [1, 2]) void play.command({ index });
    await proceed();
    server.newest().send({ type: "resync", ack: 0, serverSeq: 1, view: { floor: 1 } });
    await proceed();
    expect(events().at(-1)).toEqual(["play.state", { lastSeq: 0, view: { floor: 1 } }]);
    await play.command({ index: 3 }).accepted;
    expect(server.newest().messages().at(-1)).toEqual({
      type: "command",
      seq: 1,
      body: { index: 3 },
    });
  });

  it("does not know a result, a score or a performance of a game", async () => {
    const { server, windows, events } = await openRunningFrame(standInForPlatform());
    const { length } = server.newest().messages();
    const invented = { method: "play.ended", payload: { ...END, score: 1_000_000 } };
    windows.platformHandle.postMessage(
      { protocol: "knit-arcade", version: 1, kind: "request", id: "invented", ...invented },
      windows.platform.origin,
    );
    await proceed();
    expect(windows.game.received.at(-1)?.data).toMatchObject({ error: { code: "unknown_method" } });
    expect(server.newest().messages()).toHaveLength(length);
    expectNames(events(), ["play.started", "play.state"]);
  });
});

// [test:game-integration/fr-005-refused#1]
describe("a command without an active session", () => {
  const refused = { code: "not_playing" };

  it("is refused during a pause and never reaches the Game Server", async () => {
    const { server, play } = await openRunningFrame(standInForPlatform());
    server.newest().cut();
    await expect(play.command({ move: "left" }).accepted).rejects.toMatchObject(refused);
    await proceed();
    server.newest().send(welcome({ resumed: true }));
    await play.command({ move: "right" }).accepted;
    const commands = server.connections.flatMap(({ messages }) =>
      messages().filter(({ type }) => type === "command"),
    );
    expect(commands).toEqual([{ type: "command", seq: 1, body: { move: "right" } }]);
  });

  it("is refused before the start, while a continue is offered, and after the end", async () => {
    const platform = standInForPlatform();
    const { server, play } = await openRunningFrame(platform);
    server
      .newest()
      .send({ type: "continue_offered", number: 1, continuesLeft: 2, expiresInMs: 30_000 });
    await expect(play.command(1).accepted).rejects.toMatchObject(refused);
    server.newest().send({ type: "continued", number: 1 });
    await expect(play.command(1).accepted).resolves.toBeUndefined();
    server.newest().send({ type: "ended", ...END });
    await expect(play.command(1).accepted).rejects.toMatchObject(refused);
  });
});

// [test:game-integration/fr-007#1]
describe("the lifecycle of a session", () => {
  it("is told from the start through a pause to the end", async () => {
    const platform = standInForPlatform();
    const { server, play, events, states } = await openRunningFrame(platform);
    await play.command({ move: "left" }).accepted;
    server.newest().cut();
    await proceed();
    expect(platform.renew).toHaveBeenCalledOnce();
    expect(server.connections).toHaveLength(2);

    // The first attempt fails, and the next one comes after a second.
    server.newest().cut();
    await proceed(1000);
    expect(server.connections).toHaveLength(3);
    expect(server.newest().messages()).toMatchObject([{ type: "hello", ticket: "ticket-3" }]);
    server.newest().send(welcome({ resumed: true, ack: 1, view: { floor: 2 } }));
    server
      .newest()
      .send({ type: "continue_offered", number: 1, continuesLeft: 2, expiresInMs: 30_000 });
    server.newest().send({ type: "continued", number: 1 });
    server.newest().send({ type: "ended", ...END });
    // The Game Server may say goodbye two seconds later.
    await proceed(2000);
    server.newest().bye("ended");
    await proceed();

    expect(events()).toEqual([
      ["play.started", { mode: "paid", resumed: false, remainingMs: 870_000 }],
      ["play.state", { lastSeq: 0, view: { floor: 1 } }],
      ["play.paused", { reason: "connection", remainingMs: 60_000 }],
      ["play.resumed", {}],
      ["play.state", { lastSeq: 1, view: { floor: 2 } }],
      ["play.continue_offered", { remainingMs: 30_000, continuesLeft: 2 }],
      ["play.ended", END],
    ]);
    expect(states.map(({ status }) => status)).toEqual([
      "starting",
      "active",
      "paused",
      "active",
      "offered",
      "active",
      "ended",
    ]);
    expect(states.at(-1)).toEqual({ status: "ended", result: END });
    await proceed(120_000);
    expect(server.connections).toHaveLength(3);
  });

  it("notices a silent connection after 20 seconds, and says that it is there itself", async () => {
    const { server, state } = await openRunningFrame(standInForPlatform());
    for (let second = 0; second < 60; second += 5) {
      await proceed(5000);
      expect(server.newest().received.at(-1)).toEqual({ type: "ping" });
      server.newest().send({ type: "pong" });
    }
    await proceed(19_999);
    expect(state()).toEqual({ status: "active" });
    await proceed(1);
    expect(state()).toEqual({ status: "paused" });
    expect(server.connections[0]?.isClosed()).toBe(true);
  });

  it("fails when the time of the pause is over", async () => {
    const platform = standInForPlatform();
    const { server, events, state } = await openRunningFrame(platform, {
      interruptionLeftMs: 10_000,
    });
    platform.renew.mockResolvedValue({ status: "unavailable" });
    server.newest().cut();
    await proceed(9999);
    expect(state()).toEqual({ status: "paused" });
    await proceed(1);
    expect(state()).toEqual({ status: "ended", result: FAILED });
    expect(events().at(-1)).toEqual(["play.ended", FAILED]);
  });

  it.each(["failed", "shutdown", "session_closed"] as const)("fails with %s", async (reason) => {
    const { server, events } = await openRunningFrame(standInForPlatform());
    server.newest().bye(reason);
    await proceed(60_000);
    expect(events().at(-1)).toEqual(["play.ended", FAILED]);
    expect(server.connections).toHaveLength(1);
  });

  it("ends a demo whose connection is lost, and lets the game start another one", async () => {
    const { server, play, events } = await openRunningFrame();
    server.newest().cut();
    await proceed(60_000);
    expect(events().at(-1)).toEqual(["play.ended", FAILED]);
    expect(server.connections).toHaveLength(1);
    await play.ready("1.2.0");
    await proceed();
    expect(server.connections).toHaveLength(2);
  });
});

// [test:game-integration/fr-008#1]
describe("a game that reloads in its frame", () => {
  it("gets the present state of the same session", async () => {
    const platform = standInForPlatform();
    const { server, play, events, load } = await openRunningFrame(platform);
    for (const index of [1, 2, 3]) await play.command({ index }).accepted;
    server.newest().send({ type: "state", serverSeq: 2, ack: 2, view: { floor: 7 } });
    await proceed(10_000);
    const before = events().length;

    const again = expectPlay(await load());
    // The game that is gone sent the third command. The new one knows nothing about it.
    server.newest().send({ type: "state", serverSeq: 3, ack: 3, view: { floor: 8 } });
    await proceed();
    expect(events()).toHaveLength(before);
    await again.ready("1.2.0");
    await proceed();
    expect(events().slice(before)).toEqual([
      ["play.started", { mode: "paid", resumed: true, remainingMs: 860_000 }],
      ["play.state", { lastSeq: 0, view: { floor: 8 } }],
    ]);

    // Its commands count from the beginning, and go on for the Game Server.
    const { seq, accepted } = again.command({ index: 4 });
    await accepted;
    expect(seq).toBe(1);
    expect(server.newest().messages().at(-1)).toMatchObject({ type: "command", seq: 4 });
    server.newest().send({ type: "state", serverSeq: 4, ack: 4, view: {} });
    await proceed();
    expect(events().at(-1)).toEqual(["play.state", { lastSeq: 1, view: {} }]);
    expect(platform.begin).toHaveBeenCalledOnce();
    expect(server.connections).toHaveLength(1);
  });

  it("learns that the session is paused, or that a continue is offered", async () => {
    const platform = standInForPlatform();
    const { server, events, load } = await openRunningFrame(platform);
    const offer = { number: 2, continuesLeft: 1, expiresInMs: 30_000 };
    server.newest().send({ type: "continue_offered", ...offer });
    await proceed(10_000);
    let before = events().length;
    await expectPlay(await load()).ready("1.2.0");
    await proceed();
    expectNames(events().slice(before), ["play.started", "play.state", "play.continue_offered"]);
    expect(events().at(-1)?.[1]).toEqual({ remainingMs: 20_000, continuesLeft: 1 });

    platform.renew.mockResolvedValue({ status: "unavailable" });
    server.newest().cut();
    await proceed(15_000);
    before = events().length;
    await expectPlay(await load()).ready("1.2.0");
    await proceed();
    expectNames(events().slice(before), ["play.started", "play.state", "play.paused"]);
    expect(events().at(-1)?.[1]).toEqual({ reason: "connection", remainingMs: 45_000 });
  });

  it("is closed when another page takes the session over", async () => {
    const { server, state } = await openRunningFrame(standInForPlatform());
    server.newest().bye("replaced");
    await proceed(60_000);
    expect(state()).toEqual({ status: "closed", reason: "replaced" });
    expect(server.connections).toHaveLength(1);
  });
});

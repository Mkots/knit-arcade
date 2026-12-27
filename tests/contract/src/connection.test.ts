import { succeed } from "@knit-arcade/game-host";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createWindowPair, GAME_ORIGIN, PLATFORM_ORIGIN } from "./fake-windows.ts";
import { connectSdk, exchange, handshake, request, settle, startPlatform } from "./setup.ts";

afterEach(() => {
  vi.useRealTimers();
});

// [test:engineering-foundation/fr-010#1]
describe("handshake", () => {
  it("gives both sides the same version, session and capabilities", async () => {
    const platform = startPlatform();
    const game = await connectSdk(platform.windows);
    const agreement = { version: 1, sessionId: "session-1", capabilities: ["diagnostics"] };
    expect(platform.agreements).toEqual([agreement]);
    expect(game).toMatchObject(agreement);
  });

  it("skips versions that only one side knows", async () => {
    const platform = startPlatform({ protocolVersions: [1, 2] });
    const [response] = await exchange(platform, handshake({ supportedVersions: [2, 1, 7] }));
    expect(response).toMatchObject({ ok: true, result: { version: 1 } });
  });

  it("keeps the session when the game connects again", async () => {
    const platform = startPlatform();
    const first = await connectSdk(platform.windows);
    first.close();
    const second = await connectSdk(platform.windows);
    expect(second.sessionId).toBe(first.sessionId);
    await expect(second.ping()).resolves.toBeUndefined();
  });
});

// [test:engineering-foundation/fr-011#1]
describe("unsupported versions", () => {
  it("ends the attempt on both sides if there is no common version", async () => {
    const platform = startPlatform({ protocolVersions: [2] });
    await expect(connectSdk(platform.windows)).rejects.toMatchObject({
      code: "unsupported_version",
      supportedVersions: [1],
    });
    expect(platform.refusals()).toBe(1);
    expect(platform.agreements).toEqual([]);
  });

  it("refuses a game that offers no version of the platform", async () => {
    const platform = startPlatform();
    const [response] = await exchange(platform, handshake({ supportedVersions: [2] }));
    expect(response).toMatchObject({
      ok: false,
      error: { code: "unsupported_version", supportedVersions: [1] },
    });
    expect(platform.refusals()).toBe(1);
    expect(platform.agreements).toEqual([]);
  });

  it("refuses a message in another version than the agreed one", async () => {
    const platform = startPlatform();
    const responses = await exchange(
      platform,
      handshake(),
      request({ version: 2 }),
      request({ id: "request-2" }),
    );
    expect(responses).toMatchObject([
      { ok: true },
      { ok: false, error: { code: "unsupported_version", supportedVersions: [1] } },
      { ok: true, correlationId: "request-2" },
    ]);
  });
});

// [test:engineering-foundation/fr-012#1]
describe("invalid messages", () => {
  it.each([
    ["a missing method", request({ method: undefined })],
    ["a version that is no number", request({ version: "1" })],
    ["a payload that does not fit", request({ payload: "text" })],
    ["an incomplete handshake", request({ method: "handshake" })],
  ])("answers %s with an error and stays usable", async (_name, message) => {
    const platform = startPlatform();
    const game = await connectSdk(platform.windows);
    const [response] = await exchange(platform, message);
    expect(response).toMatchObject({
      kind: "response",
      correlationId: "request-1",
      ok: false,
      error: { code: "invalid_message" },
    });
    await expect(game.ping()).resolves.toBeUndefined();
  });

  it.each([
    ["text", "hello"],
    ["nothing", null],
    ["another protocol", request({ protocol: "other" })],
    ["a request without an ID", request({ id: undefined })],
    ["an ID that is too long", request({ id: "x".repeat(65) })],
    ["a response", request({ kind: "response" })],
  ])("drops %s and stays usable", async (_name, message) => {
    const platform = startPlatform();
    const game = await connectSdk(platform.windows);
    expect(await exchange(platform, message)).toEqual([]);
    await expect(game.ping()).resolves.toBeUndefined();
  });

  it("refuses requests before the handshake", async () => {
    const [response] = await exchange(startPlatform(), request());
    expect(response).toMatchObject({ ok: false, error: { code: "handshake_required" } });
  });

  it("lets a game survive invalid messages and results of the platform", async () => {
    const windows = createWindowPair();
    const connecting = connectSdk(windows);
    windows.gameHandle.postMessage("nonsense", GAME_ORIGIN);
    const [sent] = windows.platform.received;
    windows.gameHandle.postMessage(
      responseTo(sent?.data, { ok: true, result: { version: 1 } }),
      GAME_ORIGIN,
    );
    await expect(connecting).rejects.toMatchObject({ code: "invalid_response" });
  });

  it.each([
    ["nothing", () => null],
    ["no ID", (valid: object) => ({ ...valid, id: undefined })],
    ["an outcome that is no boolean", (valid: object) => ({ ...valid, ok: "yes" })],
    ["a failure without an error", (valid: object) => ({ ...valid, ok: false })],
    ["another protocol", (valid: object) => ({ ...valid, protocol: "other" })],
    ["another version", (valid: object) => ({ ...valid, version: 2 })],
  ])("makes the game ignore a response with %s", async (_name, spoil) => {
    const { windows, connection } = startPlatform();
    const game = await connectSdk(windows);
    connection.dispose();
    const settled = vi.fn();
    const ping = game.ping().finally(settled);
    const valid = responseTo(windows.platform.received.at(-1)?.data, { ok: true, result: {} });

    windows.gameHandle.postMessage(spoil(valid), GAME_ORIGIN);
    await settle();
    expect(settled).not.toHaveBeenCalled();
    windows.gameHandle.postMessage(valid, GAME_ORIGIN);
    await expect(ping).resolves.toBeUndefined();
  });
});

// [test:engineering-foundation/fr-013#1]
describe("trusted senders", () => {
  it.each([
    ["another window", GAME_ORIGIN, {}],
    ["no window", GAME_ORIGIN, null],
    ["another origin in the frame", "https://evil.example", undefined],
  ])("makes the platform ignore %s", async (_name, origin, source) => {
    const platform = startPlatform();
    const { windows } = platform;
    const message = { data: handshake(), targetOrigin: PLATFORM_ORIGIN };
    windows.platform.deliver(message, origin, source === undefined ? windows.gameHandle : source);
    await settle();
    expect(windows.game.received).toEqual([]);
    expect(platform.agreements).toEqual([]);
  });

  it.each([
    ["another window", PLATFORM_ORIGIN, {}],
    ["another origin", "https://evil.example", undefined],
  ])("makes the game ignore %s", async (_name, origin, source) => {
    const { windows } = startPlatform();
    const game = await connectSdk(windows);
    const ended = vi.fn();
    game.onSessionEnded(ended);
    const data = { ...sessionEnded(), id: "event-1" };
    windows.game.deliver(
      { data, targetOrigin: GAME_ORIGIN },
      origin,
      source === undefined ? windows.platformHandle : source,
    );
    await settle();
    expect(ended).not.toHaveBeenCalled();
  });

  it("addresses every message to exactly the expected origin", async () => {
    const { windows, connection } = startPlatform();
    const game = await connectSdk(windows);
    await game.ping();
    connection.sendEnded("closed");
    expect(targets(windows.platform.received)).toEqual([PLATFORM_ORIGIN, PLATFORM_ORIGIN]);
    expect(targets(windows.game.received)).toEqual([GAME_ORIGIN, GAME_ORIGIN, GAME_ORIGIN]);
  });

  it("makes the game send nothing to a platform that it does not trust", async () => {
    const windows = createWindowPair("?knit-host=https://evil.example");
    await expect(connectSdk(windows)).rejects.toMatchObject({ code: "untrusted_host" });
    expect(windows.platform.received).toEqual([]);
  });

  it("tells a game that runs on its own that there is no platform", async () => {
    const windows = createWindowPair("");
    await expect(connectSdk(windows)).rejects.toMatchObject({ code: "not_embedded" });
  });
});

// [test:engineering-foundation/fr-014#1]
describe("capabilities", () => {
  it.each([
    ["the manifest does not declare it", { capabilities: [] }, ["diagnostics" as const]],
    ["the game did not request it", { capabilities: ["diagnostics"] }, []],
  ])("refuses a request if %s", async (_name, manifest, capabilities) => {
    const game = await connectSdk(startPlatform(manifest).windows, { capabilities });
    expect(game.capabilities).toEqual([]);
    await expect(game.ping()).rejects.toMatchObject({ code: "capability_denied" });
  });

  it("allows a request if both agree", async () => {
    const game = await connectSdk(startPlatform().windows);
    expect(game.capabilities).toEqual(["diagnostics"]);
    await expect(game.ping()).resolves.toBeUndefined();
  });
});

// [test:engineering-foundation/fr-015#1]
describe("matching responses", () => {
  it("settles each request with its own response, whatever the order is", async () => {
    const { windows, connection } = startPlatform();
    const game = await connectSdk(windows);
    connection.dispose();
    const settled: string[] = [];
    const first = game.ping().then(() => settled.push("first"));
    const second = game.ping().catch(() => settled.push("second"));
    const [, firstSent, secondSent] = windows.platform.received;

    const error = { code: "invalid_message", message: "No" };
    windows.gameHandle.postMessage(responseTo(secondSent?.data, { ok: false, error }), GAME_ORIGIN);
    await second;
    expect(settled).toEqual(["second"]);
    windows.gameHandle.postMessage(
      responseTo(firstSent?.data, { ok: true, result: {} }),
      GAME_ORIGIN,
    );
    await first;
    expect(settled).toEqual(["second", "first"]);
  });

  it("ignores a response that belongs to no request", async () => {
    const { windows } = startPlatform();
    const game = await connectSdk(windows);
    windows.gameHandle.postMessage(
      responseTo({ id: "never-sent" }, { ok: true, result: {} }),
      GAME_ORIGIN,
    );
    await settle();
    await expect(game.ping()).resolves.toBeUndefined();
  });
});

// [test:engineering-foundation/fr-016#1]
describe("time limits", () => {
  it("fails a request without an answer, and ignores the late answer", async () => {
    const { windows, connection } = startPlatform();
    const game = await connectSdk(windows, { requestTimeoutMs: 1000 });
    connection.dispose();
    vi.useFakeTimers();
    const outcome = vi.fn();
    const ping = game.ping().catch(outcome);
    await vi.advanceTimersByTimeAsync(999);
    expect(outcome).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await ping;
    expect(outcome).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ code: "timeout" }));

    const [, sent] = windows.platform.received;
    windows.gameHandle.postMessage(responseTo(sent?.data, { ok: true, result: {} }), GAME_ORIGIN);
    await vi.advanceTimersByTimeAsync(0);
    expect(outcome).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("fails the connection if the platform does not answer the handshake", async () => {
    vi.useFakeTimers();
    const windows = createWindowPair();
    const connecting = connectSdk(windows, { handshakeTimeoutMs: 1000 }).catch(
      (error: unknown) => error,
    );
    await vi.advanceTimersByTimeAsync(1000);
    expect(await connecting).toMatchObject({ code: "timeout" });
    expect(windows.game.listenerCount).toBe(0);
  });
});

// [test:engineering-foundation/fr-017#1]
describe("unknown messages", () => {
  it("answers an unknown method with an error of its own", async () => {
    const [, response] = await exchange(
      startPlatform(),
      handshake(),
      request({ method: "wallet.debit", payload: { amount: 1 } }),
    );
    expect(response).toMatchObject({ ok: false, error: { code: "unknown_method" } });
  });

  it("makes the game ignore an unknown event", async () => {
    const { windows } = startPlatform();
    const game = await connectSdk(windows);
    const ended = vi.fn();
    game.onSessionEnded(ended);
    windows.gameHandle.postMessage({ ...sessionEnded(), name: "session.paused" }, GAME_ORIGIN);
    await settle();
    expect(ended).not.toHaveBeenCalled();
    await expect(game.ping()).resolves.toBeUndefined();
  });
});

// [test:engineering-foundation/fr-018#1]
describe("cleanup", () => {
  it("tells the game, fails its open requests and stops listening", async () => {
    const { windows, connection } = startPlatform();
    const game = await connectSdk(windows);
    const ended = vi.fn();
    game.onSessionEnded(ended);

    connection.dispose();
    const open = game.ping();
    connection.sendEnded("closed");
    await expect(open).rejects.toMatchObject({ code: "closed" });
    expect(ended).toHaveBeenCalledExactlyOnceWith("closed");
    await expect(game.ping()).rejects.toMatchObject({ code: "closed" });
    expect(windows.platform.listenerCount).toBe(0);
    expect(windows.game.listenerCount).toBe(0);
  });

  it("handles no message after the end", async () => {
    const platform = startPlatform();
    await exchange(platform, handshake());
    platform.connection.dispose();
    expect(await exchange(platform, request())).toEqual([]);
  });

  it("tells a listener that comes too late", async () => {
    const { windows, connection } = startPlatform();
    const game = await connectSdk(windows);
    connection.sendEnded("failed");
    await settle();
    const ended = vi.fn();
    const removed = vi.fn();
    game.onSessionEnded(ended);
    game.onSessionEnded(removed)();
    await settle();
    expect(ended).toHaveBeenCalledExactlyOnceWith("failed");
    expect(removed).not.toHaveBeenCalled();
  });

  it("does not call a listener that was removed", async () => {
    const { windows, connection } = startPlatform();
    const game = await connectSdk(windows);
    const ended = vi.fn();
    game.onSessionEnded(ended)();
    connection.sendEnded("closed");
    await settle();
    expect(ended).not.toHaveBeenCalled();
  });
});

// [test:engineering-foundation/fr-020#2]
describe("what a game gets", () => {
  it("tells the game nothing but version, session and capabilities", async () => {
    const platform = startPlatform();
    await exchange(platform, handshake());
    await exchange(platform, request({ id: "request-2" }));
    await exchange(platform, request({ id: "request-3", method: "unknown" }));
    platform.connection.sendEnded("closed");

    const envelope = { protocol: "knit-arcade", version: 1, id: expect.any(String) };
    const response = { ...envelope, kind: "response" };
    expect(platform.windows.game.received.map(({ data }) => data)).toEqual([
      {
        ...response,
        correlationId: "request-1",
        ok: true,
        result: { version: 1, sessionId: "session-1", capabilities: ["diagnostics"] },
      },
      { ...response, correlationId: "request-2", ok: true, result: {} },
      {
        ...response,
        correlationId: "request-3",
        ok: false,
        error: { code: "unknown_method", message: "There is no such method" },
      },
      { ...envelope, kind: "event", name: "session.ended", payload: { reason: "closed" } },
    ]);
  });

  it("is nothing else, also when a function knows more", async () => {
    const lists = { quests: [], achievements: [] };
    const known = { ...lists, nickname: "purl", accountId: "account-1" };
    const { windows, connection } = startPlatform({
      capabilities: ["progress"],
      functions: { methods: { "progress.list": () => succeed(known) } },
    });
    const game = await connectSdk(windows, { capabilities: ["progress"] });
    await expect(game.progress?.list()).resolves.toEqual(lists);
    connection.sendEvent("progress.updated", known);
    const [, answer, event] = windows.game.received.map(({ data }) => data);
    expect(answer).toMatchObject({ result: lists });
    expect(event).toMatchObject({ payload: lists });
    expect(JSON.stringify([answer, event])).not.toMatch(/purl|account/);
  });
});

function targets(messages: readonly { targetOrigin: string }[]): string[] {
  return messages.map(({ targetOrigin }) => targetOrigin);
}

function sessionEnded(): Record<string, unknown> {
  return {
    protocol: "knit-arcade",
    version: 1,
    kind: "event",
    id: "event-1",
    name: "session.ended",
    payload: { reason: "closed" },
  };
}

function responseTo(sent: unknown, outcome: Record<string, unknown>): Record<string, unknown> {
  const id = typeof sent === "object" && sent !== null && "id" in sent ? sent.id : undefined;
  return {
    protocol: "knit-arcade",
    version: 1,
    kind: "response",
    id: "response-1",
    correlationId: id,
    ...outcome,
  };
}

import { type Answer, type GameFunctions, succeed } from "@knit-arcade/game-host";
import type { Capability } from "@knit-arcade/game-protocol";
import type { GameConnection } from "@knit-arcade/game-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";

import { connectSdk, exchange, handshake, request, settle, startPlatform } from "./setup.ts";

const GROUPS = ["play", "purchases", "storage", "progress", "preferences"] as const;
const preferences = { locale: "en", theme: "dark", sound: true, reducedMotion: false } as const;
const lists = { quests: [], achievements: [] };
const none = { revision: 0, formatVersion: null, document: null, savedAt: null };

afterEach(() => {
  vi.useRealTimers();
});

/** A platform that carries out everything, and records what it was asked for. */
function startFunctions(capabilities: readonly Capability[] = GROUPS) {
  const calls: unknown[] = [];
  const record = <T>(name: string, result: T) => {
    return (payload: unknown): Answer<T> => {
      calls.push([name, payload]);
      return succeed(result);
    };
  };
  const functions: GameFunctions = {
    isPlaying: () => true,
    methods: {
      "play.ready": record("play.ready", {}),
      "play.command": record("play.command", {}),
      "play.exit": record("play.exit", {}),
      "purchase.request": record("purchase.request", { status: "completed" }),
      "storage.load": record("storage.load", none),
      "storage.save": record("storage.save", {
        saved: true,
        revision: 1,
        savedAt: "2026-12-27T10:15:00.000Z",
      }),
      "progress.list": record("progress.list", lists),
    },
  };
  return { ...startPlatform({ capabilities: [...capabilities], functions }), calls };
}

const required = <T>(group: T | undefined): T => {
  if (group === undefined) throw new Error("The group was not granted");
  return group;
};

/** Uses every function of every group. */
const USES: Readonly<
  Record<(typeof GROUPS)[number], (game: GameConnection) => Promise<unknown>[]>
> = {
  play: (game) => {
    const play = required(game.play);
    return [
      play.ready("1.0.0").then(() => "ready"),
      play.command({ move: "left" }).accepted.then(() => "accepted"),
      play.exit().then(() => "left"),
    ];
  },
  purchases: (game) => [required(game.purchases).request("continue")],
  storage: (game) => {
    const storage = required(game.storage);
    const save = { document: {}, formatVersion: 1, expectedRevision: 0 };
    return [storage.load(), storage.save(save)];
  },
  progress: (game) => [required(game.progress).list()],
  preferences: () => [],
};

// [test:game-integration/fr-002#1]
describe("A game uses only the groups that were granted to it", () => {
  it.each(GROUPS)("uses %s and nothing else", async (granted) => {
    const platform = startFunctions([granted]);
    const game = await connectSdk(platform.windows, { capabilities: GROUPS });
    expect(GROUPS.filter((group) => game[group] !== undefined)).toEqual([granted]);
    const answers = USES[granted](game);
    for (const answer of answers) await expect(answer).resolves.toBeDefined();
    expect(platform.calls).toHaveLength(answers.length);
  });

  it("is refused everything else, also without the SDK", async () => {
    const platform = startFunctions([]);
    const methods = [
      "play.ready",
      "play.command",
      "play.exit",
      "purchase.request",
      "storage.load",
      "storage.save",
      "progress.list",
    ];
    const [, ...answers] = await exchange(
      platform,
      handshake({ requestedCapabilities: GROUPS }),
      ...methods.map((method) => request({ id: method, method })),
    );
    expect(answers).toMatchObject(
      methods.map((method) => ({
        correlationId: method,
        ok: false,
        error: { code: "capability_denied" },
      })),
    );
    expect(platform.calls).toEqual([]);
  });

  it("gets no event of another group", async () => {
    const platform = startFunctions(["preferences"]);
    const game = await connectSdk(platform.windows, { capabilities: GROUPS });
    platform.connection.sendEvent("play.resumed", {});
    platform.connection.sendEvent("progress.updated", lists);
    platform.connection.sendEvent("preferences.changed", preferences);
    await settle();
    const events = platform.windows.game.received.slice(1).map(({ data }) => data);
    expect(events).toMatchObject([{ kind: "event", name: "preferences.changed" }]);

    // Whoever listens later still learns the last ones.
    const listener = vi.fn();
    game.preferences?.onChanged(listener);
    await settle();
    expect(listener).toHaveBeenCalledExactlyOnceWith(preferences);
  });

  it("works without any group as before", async () => {
    const game = await connectSdk(startPlatform().windows);
    expect(GROUPS.filter((group) => game[group] !== undefined)).toEqual([]);
    await expect(game.ping()).resolves.toBeUndefined();
  });

  it("learns that the page does not offer a function", async () => {
    const { windows } = startPlatform({ capabilities: ["storage"] });
    const game = await connectSdk(windows, { capabilities: ["storage"] });
    await expect(game.storage?.load()).rejects.toMatchObject({ code: "unavailable" });
  });

  it("gets no answer that belongs to the document before a reload", async () => {
    const loaded = Promise.withResolvers<Answer<typeof none>>();
    const { windows } = startPlatform({
      capabilities: ["storage"],
      functions: { methods: { "storage.load": () => loaded.promise } },
    });
    const before = await connectSdk(windows, { capabilities: ["storage"] });
    void before.storage?.load().catch(() => undefined);
    await connectSdk(windows, { capabilities: ["storage"] });
    const { length } = windows.game.received;
    loaded.resolve(succeed(none));
    await settle();
    expect(windows.game.received).toHaveLength(length);
    before.close();
  });

  it("waits 90 seconds for a purchase, and 5 for everything else", async () => {
    vi.useFakeTimers();
    const { windows, connection } = startFunctions();
    const game = await connectSdk(windows, { capabilities: GROUPS });
    connection.dispose();
    const outcomes: string[] = [];
    game.purchases?.request("continue").catch(() => outcomes.push("purchase"));
    game.storage?.load().catch(() => outcomes.push("load"));
    await vi.advanceTimersByTimeAsync(5000);
    expect(outcomes).toEqual(["load"]);
    await vi.advanceTimersByTimeAsync(84_999);
    expect(outcomes).toEqual(["load"]);
    await vi.advanceTimersByTimeAsync(1);
    expect(outcomes).toEqual(["load", "purchase"]);
  });
});

// [test:game-integration/fr-006#1]
it("refuses the 31st command within one second, and passes the 30 before it on", async () => {
  vi.useFakeTimers();
  const { windows, calls } = startFunctions();
  const game = await connectSdk(windows, { capabilities: ["play"] });
  const send = (index: number) => game.play?.command({ index }).accepted;
  const first = Array.from({ length: 30 }, (_, index) => send(index));
  for (const accepted of first) await accepted;

  await vi.advanceTimersByTimeAsync(999);
  await expect(send(30)).rejects.toMatchObject({ code: "rate_limited" });
  expect(calls).toHaveLength(30);

  await vi.advanceTimersByTimeAsync(1);
  await expect(send(31)).resolves.toBeUndefined();
  expect(calls.map((call) => (Array.isArray(call) ? call[1] : call))).toEqual(
    [...first.keys(), 31].map((index) => ({ seq: index + 1, command: { index } })),
  );
});

// [test:game-integration/fr-006-size#1]
describe("large messages", () => {
  const encoder = new TextEncoder();
  const bytesOf = (message: unknown): number => encoder.encode(JSON.stringify(message)).length;

  /** A message with exactly this many bytes. */
  function fill(bytes: number, fields: Record<string, unknown> = {}): Record<string, unknown> {
    const message = request({ ...fields, padding: "" });
    return { ...message, padding: "x".repeat(bytes - bytesOf(message)) };
  }

  it("refuses 65 537 bytes, accepts 65 536, and stays usable", async () => {
    const [, tooLarge, largest] = await exchange(
      startPlatform(),
      handshake(),
      fill(65_537),
      fill(65_536, { id: "request-2" }),
    );
    expect(tooLarge).toMatchObject({ ok: false, error: { code: "message_too_large" } });
    expect(largest).toMatchObject({ correlationId: "request-2", ok: true });
  });

  it("does not count the document of a save, which has its own limit", async () => {
    const platform = startFunctions();
    const game = await connectSdk(platform.windows, { capabilities: GROUPS });
    const save = (bytes: number) =>
      game.storage?.save({
        document: { a: "x".repeat(bytes - bytesOf({ a: "" })) },
        formatVersion: 1,
        expectedRevision: 0,
      });
    await expect(save(65_536)).resolves.toMatchObject({ saved: true });
    await expect(save(65_537)).rejects.toMatchObject({ code: "storage_too_large" });
    expect(platform.calls).toHaveLength(1);
  });

  it("refuses a command that the Game Server would not accept", async () => {
    const platform = startFunctions();
    const game = await connectSdk(platform.windows, { capabilities: GROUPS });
    const command = (bytes: number) => game.play?.command("x".repeat(bytes - 2)).accepted;
    await expect(command(4097)).rejects.toMatchObject({ code: "message_too_large" });
    await expect(command(4096)).resolves.toBeUndefined();
    expect(platform.calls).toHaveLength(1);
  });
});

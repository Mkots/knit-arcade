import { describe, expect, it } from "vitest";

import {
  type EventName,
  EVENTS,
  grantCapabilities,
  isEventName,
  isMethodName,
  type MethodName,
  METHODS,
  platformMessageSchema,
  requestSchema,
} from "./index.ts";

const none = { revision: 0, formatVersion: null, document: null, savedAt: null };
const saved = {
  revision: 7,
  formatVersion: 2,
  document: { runs: 4 },
  savedAt: "2026-12-27T10:15:00.000Z",
};
const quest = { text: "Play 3 games", progress: 1, target: 3, completed: false };
const achievement = {
  title: "Night owl",
  description: "Survive",
  tier: "gold",
  progress: 90,
  target: null,
  completed: true,
};

describe("the methods", () => {
  it("have the names and rights of the contract", () => {
    const rights = Object.entries(METHODS).map(([name, { capability }]) => [name, capability]);
    expect(Object.fromEntries(rights)).toEqual({
      "diagnostics.ping": "diagnostics",
      "play.ready": "play",
      "play.command": "play",
      "play.exit": "play",
      "purchase.request": "purchases",
      "storage.load": "storage",
      "storage.save": "storage",
      "progress.list": "progress",
    });
    expect(isMethodName("play.ready")).toBe(true);
    expect(isMethodName("toString")).toBe(false);
  });

  it.each<[MethodName, unknown]>([
    ["play.ready", { clientVersion: "1.12.0" }],
    ["play.command", { seq: 12, command: { move: "left" } }],
    ["play.command", { seq: 1, command: null }],
    ["play.exit", {}],
    ["purchase.request", { kind: "continue" }],
    ["purchase.request", { kind: "extra_attempt" }],
    ["storage.load", {}],
    ["storage.save", { document: { runs: 4 }, formatVersion: 2, expectedRevision: 0 }],
    ["progress.list", {}],
  ])("%s takes %j", (method, payload) => {
    expect(METHODS[method].payload.parse(payload)).toEqual(payload);
  });

  it.each<[MethodName, unknown]>([
    ["play.ready", {}],
    ["play.ready", { clientVersion: "1.2" }],
    ["play.command", { seq: 0, command: 1 }],
    ["play.command", { seq: 1.5, command: 1 }],
    ["play.command", { seq: 1 }],
    ["purchase.request", { kind: "beads" }],
    ["storage.save", { document: [], formatVersion: 2, expectedRevision: 0 }],
    ["storage.save", { document: {}, formatVersion: 0, expectedRevision: 0 }],
    ["storage.save", { document: {}, formatVersion: 1, expectedRevision: -1 }],
  ])("%s refuses %j", (method, payload) => {
    expect(METHODS[method].payload.safeParse(payload).success).toBe(false);
  });

  it.each<[MethodName, unknown]>([
    ["purchase.request", { status: "completed" }],
    ["purchase.request", { status: "declined", reason: "expired" }],
    ["storage.load", none],
    ["storage.load", saved],
    ["storage.save", { saved: true, revision: 7, savedAt: saved.savedAt }],
    ["storage.save", { saved: false, code: "storage_conflict", current: saved }],
    ["progress.list", { quests: [quest], achievements: [achievement] }],
  ])("%s answers %j", (method, result) => {
    expect(METHODS[method].result.parse(result)).toEqual(result);
  });

  it("counts an unknown reason as declined", () => {
    const result = { status: "declined", reason: "from_the_future" };
    expect(METHODS["purchase.request"].result.parse(result).status).toBe("declined");
  });

  it("refuses a load that has a document without its version", () => {
    const { result } = METHODS["storage.load"];
    expect(result.safeParse({ ...saved, formatVersion: null }).success).toBe(false);
  });
});

describe("the events", () => {
  it("have the names and rights of the contract", () => {
    const rights = Object.entries(EVENTS).map(([name, { capability }]) => [name, capability]);
    expect(Object.fromEntries(rights)).toEqual({
      "play.started": "play",
      "play.state": "play",
      "play.command_handled": "play",
      "play.paused": "play",
      "play.resumed": "play",
      "play.continue_offered": "play",
      "play.ended": "play",
      "progress.updated": "progress",
      "preferences.changed": "preferences",
    });
    expect(isEventName("session.ended")).toBe(false);
  });

  it.each<[EventName, unknown]>([
    ["play.started", { mode: "demo", resumed: false, remainingMs: 900_000 }],
    ["play.state", { lastSeq: 0, view: { floor: 1 } }],
    ["play.command_handled", { lastSeq: 3, refused: null }],
    ["play.command_handled", { lastSeq: 3, refused: "blocked_by_wall" }],
    ["play.paused", { reason: "connection", remainingMs: 60_000 }],
    ["play.resumed", {}],
    ["play.continue_offered", { remainingMs: 30_000, continuesLeft: 2 }],
    ["play.ended", { outcome: "defeated", score: 700, performance: 291 }],
    ["play.ended", { outcome: "failed", score: null, performance: null }],
    ["progress.updated", { quests: [], achievements: [] }],
    ["preferences.changed", { locale: "en", theme: "dark", sound: true, reducedMotion: false }],
  ])("%s has %j", (event, payload) => {
    expect(EVENTS[event].payload.parse(payload)).toEqual(payload);
  });

  it.each<[EventName, unknown]>([
    ["play.state", { lastSeq: 0 }],
    ["play.ended", { outcome: "won", score: 1, performance: 1 }],
    ["play.ended", { outcome: "completed", score: 1, performance: 1001 }],
    ["preferences.changed", { locale: "en", theme: "system", sound: true, reducedMotion: false }],
  ])("%s cannot have %j", (event, payload) => {
    expect(EVENTS[event].payload.safeParse(payload).success).toBe(false);
  });

  it("keep what they do not define to themselves", () => {
    const ended = { outcome: "completed", score: 1, performance: 1 };
    expect(EVENTS["play.ended"].payload.parse({ ...ended, balance: 40 })).toEqual(ended);
  });
});

it("reads the messages of the examples", () => {
  const envelope = { protocol: "knit-arcade", version: 1 };
  const purchase = { method: "purchase.request", payload: { kind: "continue" } };
  const request = { ...envelope, kind: "request", id: "a1", ...purchase };
  const response = { ...envelope, kind: "response", id: "p8", correlationId: "a2", ok: false };
  const error = { code: "rate_limited", message: "Too many commands", retryAfterMs: 200 };
  expect(requestSchema.parse(request)).toEqual(request);
  expect(platformMessageSchema.parse({ ...response, error })).toEqual({ ...response, error });
});

it("grants the new groups only to a game that may have them", () => {
  expect(grantCapabilities(["play", "storage"], ["preferences", "play"])).toEqual(["play"]);
});

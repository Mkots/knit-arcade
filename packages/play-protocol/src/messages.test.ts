import { describe, expect, it } from "vitest";

import {
  BYE_CLOSE_CODES,
  byteLength,
  type ClientMessage,
  clientMessageSchema,
  MAX_CLIENT_MESSAGE_BYTES,
  MAX_COMMAND_BYTES,
  MAX_VIEW_BYTES,
  type ServerMessage,
  serverMessageSchema,
} from "./index.ts";

const demo = { type: "hello", gameId: "dungeon-run", clientVersion: "1.2.0", mode: "demo" };
const paid = { ...demo, mode: "paid", ticket: "eyJ" };

describe("A message of the page", () => {
  it.each<ClientMessage | object>([
    demo,
    paid,
    { type: "command", seq: 1, body: { kind: "move", direction: "up" } },
    { type: "command", seq: 2, body: null },
    { type: "continue", ticket: "eyJ" },
    { type: "exit" },
    { type: "ping" },
  ])("is accepted as %o", (message) => {
    expect(clientMessageSchema.parse(message)).toEqual(message);
  });

  it("may have fields that this version does not know", () => {
    expect(clientMessageSchema.parse({ type: "ping", sentAt: 5 })).toEqual({ type: "ping" });
  });

  it.each([
    ["an unknown type", { type: "score", score: 1000 }],
    ["no type", { seq: 1 }],
    ["no object", "ping"],
    ["a paid mode without a ticket", { ...demo, mode: "paid" }],
    ["a demo with a ticket", { ...demo, ticket: "eyJ" }],
    ["an unknown mode", { ...demo, mode: "free" }],
    ["a game that is no slug", { ...demo, gameId: "../dungeon" }],
    ["a version that is no version", { ...demo, clientVersion: "1.2" }],
    ["a command with the number 0", { type: "command", seq: 0, body: {} }],
    ["a command with a fraction as number", { type: "command", seq: 1.5, body: {} }],
    ["a command without a body", { type: "command", seq: 1 }],
    ["a continue without a ticket", { type: "continue" }],
  ])("is refused with %s", (_, message) => {
    expect(clientMessageSchema.safeParse(message).success).toBe(false);
  });
});

describe("A message of the server", () => {
  const view = { floor: 1, health: 10 };
  const welcome = {
    type: "welcome",
    mode: "paid",
    resumed: false,
    phase: "running",
    ack: 0,
    serverSeq: 1,
    view,
    sessionLeftMs: 868_000,
    interruptionLeftMs: 60_000,
  };
  const offer = { number: 1, continuesLeft: 2, expiresInMs: 30_000 };

  it.each<ServerMessage | object>([
    welcome,
    { ...welcome, resumed: true, phase: "awaiting_continue", offer },
    { type: "state", serverSeq: 2, ack: 1, view },
    { type: "ack", seq: 1 },
    { type: "rejected", seq: 2, reason: "card_already_open" },
    { type: "resync", ack: 1, serverSeq: 3, view },
    { type: "continue_offered", ...offer },
    { type: "continued", number: 1 },
    { type: "ended", outcome: "abandoned", score: 0, performance: 0 },
    { type: "error", code: "continue_expired" },
    { type: "pong" },
    { type: "bye", reason: "ticket_expired" },
  ])("is accepted as %o", (message) => {
    expect(serverMessageSchema.parse(message)).toEqual(message);
  });

  it.each([
    ["an unknown outcome", { type: "ended", outcome: "won", score: 0, performance: 0 }],
    [
      "a performance above 1000",
      { type: "ended", outcome: "completed", score: 0, performance: 1001 },
    ],
    ["a reason that is no code", { type: "rejected", seq: 2, reason: "Card already open" }],
    ["an unknown reason for the end", { type: "bye", reason: "tired" }],
    ["a state without a view", { type: "state", serverSeq: 2, ack: 1 }],
  ])("is refused with %s", (_, message) => {
    expect(serverMessageSchema.safeParse(message).success).toBe(false);
  });
});

it("measures messages in bytes and not in characters", () => {
  expect(byteLength("abc")).toBe(3);
  expect(byteLength("äß€")).toBe(7);
  expect([MAX_COMMAND_BYTES, MAX_CLIENT_MESSAGE_BYTES, MAX_VIEW_BYTES]).toEqual([
    4096, 8192, 32_768,
  ]);
});

it("closes the connection with the code of its reason", () => {
  expect(BYE_CLOSE_CODES).toMatchObject({
    ended: 1000,
    message_too_large: 1009,
    invalid_message: 4400,
    ticket_expired: 4401,
    unknown_session: 4404,
    session_closed: 4409,
    demo_limit: 4429,
    failed: 4500,
    game_unavailable: 4503,
    shutdown: 1001,
  });
});

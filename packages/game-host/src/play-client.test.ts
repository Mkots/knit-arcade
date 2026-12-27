import type { ServerMessage } from "@knit-arcade/play-protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PaidSession, SocketEvents } from "./index.ts";
import { startPlayClient } from "./play-client.ts";

type Welcome = Extract<ServerMessage, { type: "welcome" }>;

const welcome: Welcome = {
  type: "welcome",
  mode: "paid",
  resumed: true,
  phase: "running",
  ack: 0,
  serverSeq: 1,
  view: {},
  sessionLeftMs: 800_000,
  interruptionLeftMs: 60_000,
};
const offer = { number: 1, continuesLeft: 2, expiresInMs: 20_000 };

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function start(continueTicket: string | null = null) {
  const sockets: { readonly events: SocketEvents; readonly sent: unknown[] }[] = [];
  const renew = vi.fn<PaidSession["renew"]>(async () => ({
    status: "open",
    ticket: "again",
    continueTicket,
  }));
  const events = {
    onWelcome: vi.fn(),
    onState: vi.fn(),
    onHandled: vi.fn(),
    onLost: vi.fn(),
    onOffered: vi.fn(),
    onContinued: vi.fn(),
    onEnded: vi.fn(),
    onReplaced: vi.fn(),
    onNotStarted: vi.fn(),
  };
  const client = startPlayClient({
    gameId: "yarn",
    clientVersion: "1.0.0",
    openSocket: (handlers) => {
      const sent: unknown[] = [];
      sockets.push({ events: handlers, sent });
      return { send: (text) => sent.push(JSON.parse(text)), close: () => undefined };
    },
    paid: { tickets: { ticket: "first", continueTicket }, renew },
    now: () => performance.now(),
    events,
  });
  const newest = () => {
    const socket = sockets.at(-1);
    if (socket === undefined) throw new Error("There is no socket");
    return socket;
  };
  const answer = (message: ServerMessage): void => newest().events.onText(JSON.stringify(message));
  newest().events.onOpen();
  return { client, events, renew, sockets, newest, answer };
}

describe("a continue that was paid and not applied", () => {
  it("is applied right after the welcome", () => {
    const { newest, answer } = start("paid");
    expect(newest().sent).toHaveLength(1);
    answer({ ...welcome, phase: "awaiting_continue", offer });
    expect(newest().sent.at(-1)).toEqual({ type: "continue", ticket: "paid" });
  });

  it("is not sent to a session that runs", () => {
    const { newest, answer } = start("paid");
    answer(welcome);
    expect(newest().sent).toHaveLength(1);
  });

  it("is not sent by a player who leaves", async () => {
    const { client, newest, answer } = start("paid");
    answer(welcome);
    newest().events.onClose();
    client.exit();
    await vi.advanceTimersByTimeAsync(0);
    answer({ ...welcome, phase: "awaiting_continue", offer });
    expect(newest().sent).toEqual([{ type: "exit" }]);
  });
});

it("ignores what it does not understand", () => {
  const { newest, answer, events } = start();
  answer(welcome);
  for (const text of ["", "null", "[", '{"type":"from_the_future"}', '{"type":"state"}']) {
    newest().events.onText(text);
  }
  expect(events.onState).not.toHaveBeenCalled();
  answer({ type: "state", serverSeq: 2, ack: 0, view: 1 });
  expect(events.onState).toHaveBeenCalledExactlyOnceWith({ lastSeq: 0, view: 1 });
});

it("does not wait for a ticket longer than the pause lasts", async () => {
  const { newest, answer, events, renew, sockets } = start();
  answer(welcome);
  const late = Promise.withResolvers<Awaited<ReturnType<typeof renew>>>();
  renew.mockReturnValueOnce(late.promise);
  newest().events.onClose();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(events.onEnded).toHaveBeenCalledOnce();
  late.resolve({ status: "open", ticket: "late", continueTicket: null });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(sockets).toHaveLength(1);
  expect(vi.getTimerCount()).toBe(0);
});

it("does nothing after it was closed", async () => {
  const { client, newest, answer, events, sockets } = start();
  answer(welcome);
  client.close();
  answer({ type: "state", serverSeq: 2, ack: 0, view: 1 });
  newest().events.onClose();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(events.onState).not.toHaveBeenCalled();
  expect(events.onLost).not.toHaveBeenCalled();
  expect(sockets).toHaveLength(1);
  expect(vi.getTimerCount()).toBe(0);
});

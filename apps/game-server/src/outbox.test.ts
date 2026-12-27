import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createOutbox, type PlaySocket } from "./outbox.ts";
import { pass, startPlayStandIn } from "./stand-ins.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A socket whose receiver only reads when the test lets it. */
function createSlowSocket() {
  const texts: string[] = [];
  const waiting: { bytes: number; onSent: () => void }[] = [];
  const socket = {
    send: vi.fn<PlaySocket["send"]>((text, onSent) => {
      texts.push(text);
      waiting.push({ bytes: text.length, onSent });
    }),
    bufferedAmount: () => waiting.reduce((sum, { bytes }) => sum + bytes, 0),
    close: vi.fn<PlaySocket["close"]>(),
    terminate: vi.fn<PlaySocket["terminate"]>(),
    pause: vi.fn<PlaySocket["pause"]>(),
    resume: vi.fn<PlaySocket["resume"]>(),
  };
  return {
    socket,
    readTypes: () => texts.map((text) => /"type":"(\w+)"/.exec(text)?.[1]),
    texts,
    readAll: () => {
      while (waiting.length > 0) waiting.shift()?.onSent();
    },
  };
}

const view = (number: number): string => JSON.stringify({ number, filling: "x".repeat(30_000) });
const state = (serverSeq: number) => ({ type: "state", serverSeq, ack: 0 }) as const;

// [test:game-server/fr-008-slow#1]
it("keeps only the newest of 200 states for a client that reads nothing", () => {
  const { socket, texts, readAll } = createSlowSocket();
  const outbox = createOutbox(socket);
  for (let number = 1; number <= 200; number += 1) outbox.sendState(state(number), view(number));
  expect(socket.bufferedAmount()).toBeLessThan(128 * 1024);
  expect(socket.terminate).not.toHaveBeenCalled();

  readAll();
  const numbers = texts.map((text) => Number(/"serverSeq":(\d+)/.exec(text)?.[1]));
  expect(numbers.length).toBeLessThan(6);
  expect(numbers.at(-1)).toBe(200);
  expect(JSON.parse(texts.at(-1) ?? "")).toMatchObject({ type: "state", view: { number: 200 } });
});

it("keeps every other message, and closes the connection above 256 KB", () => {
  const { socket, readTypes } = createSlowSocket();
  const outbox = createOutbox(socket);
  for (let seq = 1; seq <= 5; seq += 1) outbox.sendState(state(seq), view(seq));
  outbox.send({ type: "ack", seq: 1 });
  expect(readTypes().at(-1)).toBe("ack");
  for (let seq = 0; seq < 10; seq += 1) {
    outbox.sendView({ type: "resync", ack: 1, serverSeq: seq }, view(seq));
  }
  expect(socket.terminate).toHaveBeenCalledOnce();
  const sent = readTypes().length;
  outbox.send({ type: "pong" });
  expect(readTypes()).toHaveLength(sent);
});

it("shows the last state before the end", () => {
  const { socket, readTypes, texts } = createSlowSocket();
  const outbox = createOutbox(socket);
  for (let seq = 1; seq <= 9; seq += 1) outbox.sendState(state(seq), view(seq));
  outbox.send({ type: "ended", outcome: "completed", score: 9, performance: 9 });
  outbox.close("ended");
  expect(readTypes().slice(-3)).toEqual(["state", "ended", "bye"]);
  expect(texts.at(-3)).toContain('"serverSeq":9');
  expect(socket.close).toHaveBeenCalledExactlyOnceWith(1000);
});

it("does not let a slow page hold up its game", async () => {
  const page = startPlayStandIn().openPage();
  page.hello();
  await pass();
  page.stopReading();
  for (let seq = 1; seq <= 200; seq += 1) {
    page.command(seq, { kind: "add", amount: 1 });
    // oxlint-disable-next-line no-await-in-loop -- the rate of commands is limited
    await pass(40);
    if (seq % 100 === 0) page.send({ type: "ping" });
  }
  page.readAgain();
  expect(page.ofType("state").at(-1)?.view).toEqual({ count: 200 });
});

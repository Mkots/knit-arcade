import * as fc from "fast-check";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { pass, startPlayStandIn } from "./stand-ins.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** How a message differs from the one that an honest page would send next. */
const messages = fc.oneof(
  {
    weight: 5,
    arbitrary: fc.record({
      type: fc.constant("command"),
      /** 0 is the right number. */
      offset: fc.oneof({ weight: 4, arbitrary: fc.constant(0) }, fc.integer({ min: -3, max: 3 })),
      body: fc.oneof(
        {
          weight: 4,
          arbitrary: fc.record({
            kind: fc.constant("add"),
            amount: fc.integer({ min: 1, max: 100 }),
          }),
        },
        fc.constantFrom<unknown>(
          { kind: "add", amount: 5000 },
          { kind: "add", amount: 1, score: 1_000_000 },
          { kind: "add", amount: 1, note: "x".repeat(4100) },
          { kind: "claim", score: 1000 },
          { count: 1000 },
        ),
        fc.jsonValue(),
      ),
    }),
  },
  fc.constantFrom<{ type: string; offset?: never; body?: never }>(
    { type: "ping" },
    { type: "wait" },
    { type: "forged-continue" },
  ),
);

function readAmount(body: unknown): number | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  if (!("kind" in body) || body.kind !== "add" || "note" in body || !("amount" in body))
    return undefined;
  const { amount } = body;
  return Number.isInteger(amount) && Number(amount) >= 1 && Number(amount) <= 100
    ? Number(amount)
    : undefined;
}

/** What an accepted command does, written down again without the server: numbers in their order, up to 1000. */
function createModel() {
  const handledAt: number[] = [];
  const model = { score: 0, lastHandled: 0 };
  return {
    model,
    receive: (seq: number, body: unknown, now: number): void => {
      if (seq !== model.lastHandled + 1) return;
      model.lastHandled = seq;
      if (handledAt.filter((at) => now - at < 1000).length >= 30) return;
      handledAt.push(now);
      const amount = readAmount(body);
      if (amount !== undefined && model.score + amount <= 1000) model.score += amount;
    },
  };
}

// [test:game-server/sc-001#1]
it("gives the result of the accepted commands for 1000 generated sequences of messages", async () => {
  const property = fc.property(fc.array(messages, { maxLength: 60 }), async (sequence) => {
    const { openPaid, platform } = startPlayStandIn();
    const page = openPaid();
    await pass();
    const { model, receive } = createModel();
    for (const { type, offset, body } of sequence) {
      if (offset !== undefined) {
        const seq = Math.max(1, model.lastHandled + 1 + offset);
        page.command(seq, body);
        receive(seq, body, performance.now());
      } else if (type === "wait") {
        // oxlint-disable-next-line no-await-in-loop -- the messages have an order
        await pass(700);
      } else page.send(type === "ping" ? { type } : { type: "continue", ticket: "a.b.c" });
    }
    page.send({ type: "ping" });
    await pass();
    page.send({ type: "exit" });
    await pass();
    expect(page.ofType("ended")).toMatchObject([{ outcome: "abandoned", score: model.score }]);
    expect(platform.ofKind("result")).toMatchObject([
      { body: { score: model.score, performance: 500, continuesApplied: 0 } },
    ]);
  });
  await fc.assert(property, { numRuns: 1000 });
}, 60_000);

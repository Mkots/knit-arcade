import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { pass, startPlayStandIn } from "./stand-ins.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const add = (amount: number) => ({ kind: "add", amount });

async function startDemo() {
  const { openPage } = startPlayStandIn();
  const page = openPage();
  page.hello();
  await pass();
  return page;
}

// [test:game-server/fr-007#1]
it("applies a repeated command once, and answers it with the last number that was handled", async () => {
  const page = await startDemo();
  page.command(1, add(5));
  page.command(1, add(5));
  await pass();
  page.command(2, add(1));
  await pass();
  page.command(1, add(50));
  await pass();
  expect(page.ofType("ack").map(({ seq }) => seq)).toEqual([1, 1, 2, 2]);
  expect(page.ofType("state").map(({ view }) => view)).toEqual([{ count: 5 }, { count: 6 }]);
});

// [test:game-server/fr-007-gap#1]
it("applies nothing after a gap, and sends the full state with the last number that was handled", async () => {
  const page = await startDemo();
  // The answer to 1 is still on its way when 3 arrives.
  page.command(1, add(5));
  page.command(3, add(100));
  await pass();
  expect(page.received.slice(1)).toMatchObject([
    { type: "ack", seq: 1 },
    { type: "state", ack: 1, view: { count: 5 } },
    { type: "resync", ack: 1, serverSeq: 2, view: { count: 5 } },
  ]);
  page.command(2, add(1));
  await pass();
  expect(page.received.at(-1)).toMatchObject({ type: "state", ack: 2, view: { count: 6 } });
});

it("applies a command that was sent before the first state arrived", async () => {
  const { openPaid } = startPlayStandIn();
  const page = openPaid();
  page.command(1, add(5));
  await pass();
  expect(page.received).toMatchObject([
    { type: "welcome", ack: 0, view: { count: 0 } },
    { type: "ack", seq: 1 },
    { type: "state", ack: 1, view: { count: 5 } },
  ]);
});

describe("A command without an effect", () => {
  it.each([
    ["that the rules refuse", { kind: "add", amount: 100, note: "again" }, "too_much"],
    ["that the module does not know", { kind: "claim", score: 1000 }, "invalid_command"],
    ["above 4 KB", { ...add(1), note: "x".repeat(4096) }, "invalid_command"],
  ])("%s has a number that counts as handled", async (_, body, reason) => {
    const page = await startDemo();
    for (let seq = 1; seq <= 10; seq += 1) page.command(seq, add(100));
    await pass();
    page.command(11, body);
    page.command(12, { ...add(0), amount: 1 });
    await pass();
    expect(page.ofType("rejected")).toEqual([
      { type: "rejected", seq: 11, reason },
      { type: "rejected", seq: 12, reason: "too_much" },
    ]);
    expect(page.ofType("state").at(-1)?.view).toEqual({ count: 1000 });
  });

  it("may be nested as deeply as its size allows", async () => {
    const page = await startDemo();
    const depth = 4000;
    page.sendText(`{"type":"command","seq":1,"body":${"[".repeat(depth)}${"]".repeat(depth)}}`);
    await pass();
    expect(page.ofType("rejected")).toMatchObject([{ seq: 1, reason: "invalid_command" }]);
  });

  it("is refused while the game does not run", async () => {
    const { openPaid } = startPlayStandIn();
    const page = openPaid();
    await pass();
    page.command(1, { kind: "lose" });
    await pass();
    page.command(2, add(1));
    await pass();
    expect(page.ofType("rejected")).toEqual([{ type: "rejected", seq: 2, reason: "not_running" }]);
  });
});

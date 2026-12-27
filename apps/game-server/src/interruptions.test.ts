import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { pass, startPlayStandIn } from "./stand-ins.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

async function startPaid() {
  const standIn = startPlayStandIn();
  const page = standIn.openPaid();
  await pass();
  page.command(1, { kind: "add", amount: 9 });
  await pass();
  return { ...standIn, page };
}

// [test:game-server/fr-011#1]
it("ends a session as abandoned after interruptions of 40 and 25 seconds, which count together", async () => {
  const { page, platform, openPaid } = await startPaid();
  page.lose();
  await pass(40_000);
  const second = openPaid("resume");
  await pass();
  expect(second.received).toMatchObject([
    { type: "welcome", resumed: true, ack: 1, view: { count: 9 }, interruptionLeftMs: 20_000 },
  ]);
  await pass(10_000);
  second.lose();
  await pass(19_999);
  expect(platform.ofKind("result")).toEqual([]);
  await pass(1);
  expect(platform.ofKind("result")).toMatchObject([
    // Game time stood still, and the score is the present one.
    { body: { outcome: "abandoned", score: 9, durationMs: 10_000 } },
  ]);
  await pass(5000);
  expect(openPaid("resume").received).toMatchObject([
    { type: "ended", outcome: "abandoned", score: 9 },
    { type: "bye", reason: "ended" },
  ]);
});

describe("A silent connection", () => {
  it("is lost after 20 seconds without a message", async () => {
    const { page, worker } = await startPaid();
    await pass(15_000);
    page.send({ type: "ping" });
    await pass(19_999);
    expect(page.closedWith()).toBeUndefined();
    expect(worker.received).not.toContain("pause");
    await pass(1);
    expect(page.closedWith()).toBe(1006);
    expect(worker.received.at(-1)).toBe("pause");
  });
});

describe("A connection that is closed for its message", () => {
  it("leaves the session, which can be resumed", async () => {
    const { page, openPaid } = await startPaid();
    page.sendText("x".repeat(9000));
    await pass(1000);
    expect(page.bye()).toBe("message_too_large");
    const next = openPaid("resume");
    await pass();
    expect(next.ofType("welcome")).toMatchObject([{ view: { count: 9 }, ack: 1 }]);
  });
});

describe("A return", () => {
  it.each([
    ["waits for the command that the worker still handles", 0],
    ["knows nothing of commands that did not get to the worker before the loss", 1000],
  ])("%s", async (_, absence) => {
    const { page, openPaid } = await startPaid();
    page.command(2, { kind: "add", amount: 1 });
    page.command(3, { kind: "add", amount: 100 });
    page.lose();
    if (absence > 0) await pass(absence);
    const next = openPaid("resume");
    await pass();
    // The third one never got to the worker, so the page has to send it again.
    expect(next.received).toMatchObject([{ type: "welcome", ack: 2, view: { count: 10 } }]);
    next.command(3, { kind: "add", amount: 5 });
    await pass();
    expect(next.received.at(-1)).toMatchObject({ type: "state", ack: 3, view: { count: 15 } });
  });

  it("replaces a page that is still connected, which cannot do anything any more", async () => {
    const { page, openPaid } = await startPaid();
    const next = openPaid("resume");
    await pass();
    expect(page.received.at(-1)).toEqual({ type: "bye", reason: "replaced" });
    page.command(2, { kind: "win" });
    await pass();
    expect(next.received).toMatchObject([{ type: "welcome", interruptionLeftMs: 60_000 }]);
  });
});

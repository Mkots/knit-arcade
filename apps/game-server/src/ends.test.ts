import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { answerWith, pass, startPlayStandIn, stayFor } from "./stand-ins.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

async function startPaid() {
  const standIn = startPlayStandIn();
  const page = standIn.openPaid();
  await pass();
  return { ...standIn, page };
}

// [test:game-server/fr-014#1]
describe("The time limit and the last command arrive together, and", () => {
  it.each(["command", "limit"])("there is one result when the %s was first", async (first) => {
    const { page, platform } = await startPaid();
    page.command(1, { kind: "add", amount: 7 });
    await stayFor(page, 870_000 - 1);
    // Without a pause in between, so the worker has answered neither of them when the other one comes.
    if (first === "command") page.command(2, { kind: "win" });
    vi.advanceTimersByTime(1);
    if (first === "limit") page.command(2, { kind: "win" });
    await pass(1000);
    const outcome = first === "command" ? "completed" : "abandoned";
    expect(page.ofType("ended")).toEqual([{ type: "ended", outcome, score: 7, performance: 500 }]);
    expect(platform.ofKind("result")).toMatchObject([{ body: { outcome, score: 7 } }]);
    expect(page.closedWith()).toBe(1000);
  });
});

describe("A session", () => {
  it("ends as abandoned when the player leaves", async () => {
    const { page, platform } = await startPaid();
    page.command(1, { kind: "add", amount: 7 });
    page.send({ type: "exit" });
    await pass();
    expect(page.received.slice(-2)).toEqual([
      { type: "ended", outcome: "abandoned", score: 7, performance: 500 },
      { type: "bye", reason: "ended" },
    ]);
    expect(platform.ofKind("result")).toMatchObject([{ body: { outcome: "abandoned" } }]);
  });

  it.each([
    ["during an offer", 1],
    ["while the platform is asked for one", 0],
  ])("ends as defeated when the player leaves %s", async (_, offers) => {
    const { page, platform } = await startPaid();
    if (offers === 0) {
      platform.answer = ({ kind }) =>
        kind === "lease" ? answerWith(503, "unavailable") : undefined;
    }
    page.command(1, { kind: "lose" });
    await pass();
    expect(page.ofType("continue_offered")).toHaveLength(offers);
    page.send({ type: "exit" });
    await pass();
    expect(page.ofType("ended")).toMatchObject([{ outcome: "defeated" }]);
    expect(platform.ofKind("result")).toHaveLength(1);
  });

  it("keeps its result, whatever arrives later", async () => {
    const { page, platform, worker, openPaid } = await startPaid();
    page.command(1, { kind: "win" });
    await pass();
    const messages = page.received.length;
    page.command(2, { kind: "add", amount: 100 });
    page.send({ type: "exit" });
    worker.fail("module_crash");
    await pass(1000);
    expect(page.received).toHaveLength(messages);
    expect(platform.ofKind("result")).toHaveLength(1);
    expect(platform.ofKind("failure")).toEqual([]);

    const again = openPaid("resume");
    await pass();
    expect(again.received).toEqual([
      { type: "ended", outcome: "completed", score: 0, performance: 500 },
      { type: "bye", reason: "ended" },
    ]);
  });

  it("is forgotten 5 minutes after its end", async () => {
    const { page, openPaid } = await startPaid();
    page.send({ type: "exit" });
    await pass(5 * 60_000 - 1);
    expect(openPaid("resume").bye()).toBe("ended");
    await pass(1);
    expect(openPaid("resume").bye()).toBe("unknown_session");
  });
});

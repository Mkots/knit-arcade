import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { pass, SILENCE, startPlayStandIn, stayFor } from "./stand-ins.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

async function startDemo() {
  const standIn = startPlayStandIn();
  // The platform is down, and every request about a demo would be recorded.
  standIn.platform.answer = () => SILENCE;
  const page = standIn.openPage();
  page.hello();
  await pass();
  return { ...standIn, page };
}

// [test:game-server/fr-006#1]
it("lets a guest play to the end while the platform is down, and reports nothing", async () => {
  const { page, platform } = await startDemo();
  expect(page.received).toMatchObject([
    { type: "welcome", mode: "demo", sessionLeftMs: 900_000, interruptionLeftMs: 0 },
  ]);
  page.command(1, { kind: "add", amount: 30 });
  await pass(60);
  page.command(2, { kind: "win" });
  await pass(120_000);
  expect(page.received.slice(-2)).toEqual([
    { type: "ended", outcome: "completed", score: 30, performance: 500 },
    { type: "bye", reason: "ended" },
  ]);
  expect(platform.reports).toEqual([]);
});

describe("A demo", () => {
  it("ends at a defeat, without an offer", async () => {
    const { page, platform } = await startDemo();
    page.command(1, { kind: "lose" });
    await pass();
    expect(page.ofType("ended")).toMatchObject([{ outcome: "defeated" }]);
    expect(page.ofType("continue_offered")).toEqual([]);
    expect(platform.reports).toEqual([]);
  });

  it("ends with its connection", async () => {
    const { page, platform, worker } = await startDemo();
    page.lose();
    await pass(120_000);
    expect(worker.received).toEqual(["create", "drop"]);
    expect(platform.reports).toEqual([]);
  });

  it("ends after 900 seconds", async () => {
    const { page, platform } = await startDemo();
    await stayFor(page, 900_000 - 1);
    expect(page.ofType("ended")).toEqual([]);
    await pass(1);
    expect(page.ofType("ended")).toMatchObject([{ outcome: "abandoned" }]);
    expect(platform.reports).toEqual([]);
  });

  it("is told when its game fails", async () => {
    const { page, platform } = await startDemo();
    page.command(1, { kind: "throw" });
    await pass(60_000);
    expect(page.received.at(-1)).toEqual({ type: "bye", reason: "failed" });
    expect(platform.reports).toEqual([]);
  });
});

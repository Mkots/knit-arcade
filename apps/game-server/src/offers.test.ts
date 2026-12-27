import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { answerWith, pass, SILENCE, startPlayStandIn } from "./stand-ins.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

async function loseAfter(count: number, standIn = startPlayStandIn()) {
  const page = standIn.openPaid();
  await pass();
  page.command(1, { kind: "add", amount: count });
  page.command(2, { kind: "lose" });
  await pass();
  return { ...standIn, page };
}

// [test:game-server/fr-013#1]
it("lets a defeated player go on once, and reports one applied continue", async () => {
  const { page, sign, platform } = await loseAfter(10);
  expect(platform.ofKind("lease").at(-1)?.body).toMatchObject({
    phase: "awaiting_continue",
    offer: { number: 1 },
    continuesApplied: 0,
  });
  expect(page.received.at(-1)).toEqual({
    type: "continue_offered",
    number: 1,
    continuesLeft: 2,
    expiresInMs: 30_000,
  });
  await pass(5000);
  page.send({ type: "continue", ticket: sign(1) });
  await pass();
  expect(page.received.slice(-2)).toMatchObject([
    { type: "continued", number: 1 },
    { type: "state", ack: 2, view: { count: 10 } },
  ]);
  expect(platform.ofKind("lease").at(-1)?.body).toMatchObject({
    phase: "running",
    continuesApplied: 1,
  });

  page.command(3, { kind: "add", amount: 5 });
  page.command(4, { kind: "win" });
  await pass();
  expect(platform.ofKind("result")).toMatchObject([
    { body: { outcome: "completed", score: 15, continuesApplied: 1 } },
  ]);
});

// [test:game-server/fr-013-late#1]
it("refuses a ticket that arrives after the offer ended, and does not count it", async () => {
  const { page, sign, platform, worker } = await loseAfter(10);
  await pass(18_000);
  page.send({ type: "ping" });
  await pass(16_999);
  expect(page.ofType("ended")).toEqual([]);
  const ticket = sign(1);
  await pass(1);
  page.send({ type: "continue", ticket });
  await pass();
  expect(page.received.slice(-2)).toMatchObject([
    { type: "ended", outcome: "defeated", score: 10 },
    { type: "error", code: "continue_expired" },
  ]);
  await pass(2000);
  expect(page.received.at(-1)).toEqual({ type: "bye", reason: "ended" });
  expect(worker.received).not.toContain("continue");
  expect(platform.ofKind("result")).toMatchObject([
    { body: { outcome: "defeated", continuesApplied: 0 } },
  ]);
});

// [test:game-server/fr-013-lost#1]
describe("An offer whose player loses the connection", () => {
  it("is still there after a return, with the rest of its time", async () => {
    const { page, openPaid, sign } = await loseAfter(10);
    await pass(4000);
    page.lose();
    await pass(6000);
    const next = openPaid("resume");
    await pass();
    expect(next.received).toMatchObject([
      {
        type: "welcome",
        phase: "awaiting_continue",
        view: { count: 10 },
        offer: { number: 1, continuesLeft: 2, expiresInMs: 20_000 },
      },
    ]);
    next.send({ type: "continue", ticket: sign(1) });
    await pass();
    expect(next.ofType("continued")).toHaveLength(1);
  });

  it("ends as defeated without a return", async () => {
    const { page, platform, worker } = await loseAfter(10);
    page.lose();
    await pass(34_999);
    expect(platform.ofKind("result")).toEqual([]);
    expect(worker.received).not.toContain("pause");
    await pass(1);
    expect(platform.ofKind("result")).toMatchObject([{ body: { outcome: "defeated" } }]);
  });
});

describe("A defeat", () => {
  it("is the end if the platform refuses the offer", async () => {
    const standIn = startPlayStandIn();
    standIn.platform.answer = ({ kind }) =>
      kind === "lease" ? answerWith(200, { leaseSeconds: 60, offer: null }) : undefined;
    const { page } = await loseAfter(10, standIn);
    expect(page.ofType("continue_offered")).toEqual([]);
    expect(page.ofType("ended")).toMatchObject([{ outcome: "defeated", score: 10 }]);
  });

  it("is the end if the platform does not confirm the offer within 10 seconds", async () => {
    const standIn = startPlayStandIn();
    const { platform } = standIn;
    platform.answer = ({ kind }) => (kind === "lease" ? answerWith(503, "unavailable") : undefined);
    const { page } = await loseAfter(10, standIn);
    await pass(9999);
    expect(page.ofType("ended")).toEqual([]);
    const questions = platform
      .ofKind("lease")
      .filter(({ body }) => body["phase"] === "awaiting_continue");
    expect(questions.length).toBeGreaterThan(2);
    platform.answer = () => SILENCE;
    await pass(1);
    expect(page.ofType("ended")).toMatchObject([{ outcome: "defeated" }]);
    expect(page.ofType("continue_offered")).toEqual([]);
  });

  it("is the end if the rules allow no continue", async () => {
    const { openPaid, platform } = startPlayStandIn();
    const page = openPaid();
    await pass();
    const { length } = platform.ofKind("lease");
    page.command(1, { kind: "lose-for-good" });
    await pass();
    expect(page.ofType("ended")).toMatchObject([{ outcome: "defeated" }]);
    expect(platform.ofKind("lease")).toHaveLength(length);
  });

  it("is the end after two continues", async () => {
    const { page, sign, platform } = await loseAfter(10);
    page.send({ type: "continue", ticket: sign(1) });
    page.command(3, { kind: "lose" });
    await pass();
    expect(page.received.at(-1)).toMatchObject({ number: 2, continuesLeft: 1 });
    page.send({ type: "continue", ticket: sign(2) });
    page.command(4, { kind: "lose" });
    await pass();
    expect(page.ofType("continue_offered")).toHaveLength(2);
    expect(platform.ofKind("result")).toMatchObject([
      { body: { outcome: "defeated", continuesApplied: 2 } },
    ]);
  });
});

describe("A ticket for a continue", () => {
  it("that arrives twice gets the same answer without a second effect", async () => {
    const { page, sign, worker } = await loseAfter(10);
    const ticket = sign(1);
    page.send({ type: "continue", ticket });
    page.send({ type: "continue", ticket });
    await pass(70_000 - 60_000);
    page.send({ type: "continue", ticket });
    await pass();
    expect(page.ofType("continued")).toEqual(
      Array.from({ length: 3 }, () => ({ type: "continued", number: 1 })),
    );
    expect(worker.received.filter((type) => type === "continue")).toHaveLength(1);
  });

  it("for something else is refused, and the offer stays", async () => {
    const { page, sign, worker } = await loseAfter(10);
    const wrong = [
      sign(2),
      sign("resume"),
      sign(1, { sid: "0199d2b0-0000-7a30-8a51-3f0c2b9e4d10" }),
      sign(1, { gid: "poker" }),
      sign(1, { major: 2 }),
      `${sign(1)}x`,
    ];
    for (const ticket of wrong) page.send({ type: "continue", ticket });
    expect(page.received.slice(-wrong.length)).toEqual(
      wrong.map(() => ({ type: "error", code: "continue_invalid" })),
    );
    expect(worker.received).not.toContain("continue");
    page.send({ type: "continue", ticket: sign(1) });
    expect(page.ofType("continued")).toHaveLength(1);
  });

  it("without an offer is refused, and the game goes on", async () => {
    const { openPaid, sign } = startPlayStandIn();
    const page = openPaid();
    await pass();
    page.send({ type: "continue", ticket: sign(1) });
    page.command(1, { kind: "add", amount: 1 });
    await pass();
    expect(page.received.slice(1)).toMatchObject([
      { type: "error", code: "continue_expired" },
      { type: "ack" },
      { type: "state" },
    ]);
  });
});

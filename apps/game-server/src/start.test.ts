import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { answerWith, pass, SESSION_ID, startPlayStandIn } from "./stand-ins.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const other = "0199d2b0-0000-7a30-8a51-3f0c2b9e4d10";

// [test:game-server/fr-005#1]
it("starts a paid session with a valid ticket, reports it, and sends the first state", async () => {
  const { openPaid, platform } = startPlayStandIn();
  const page = openPaid();
  await pass();
  expect(platform.reports).toMatchObject([
    { id: SESSION_ID, kind: "start", body: { moduleVersion: "1.4.2" } },
  ]);
  expect(page.received).toEqual([
    {
      type: "welcome",
      mode: "paid",
      resumed: false,
      phase: "running",
      ack: 0,
      serverSeq: 1,
      view: { count: 0 },
      sessionLeftMs: 870_000,
      interruptionLeftMs: 60_000,
    },
  ]);
});

// [test:game-server/fr-005-ticket#1]
it("starts no game with a used, changed, expired or foreign ticket", async () => {
  const { openPage, openPaid, sign, platform, worker } = startPlayStandIn();
  const ticket = sign();
  const open = (value: string) => {
    const page = openPage();
    page.hello({ mode: "paid", ticket: value });
    return page;
  };
  open(ticket);
  await pass();
  expect(worker.received).toEqual(["create"]);

  const [header, , signature] = ticket.split(".");
  const [, claims] = sign("start", { sid: other }).split(".");
  const late = sign("start", { sid: other });
  const pages = [
    open(ticket),
    open([header, claims, signature].join(".")),
    openPaid("start", { sid: other, gid: "poker" }),
    openPaid("start", { sid: other, mod: "poker" }),
    openPaid("start", { sid: other, major: 2 }),
    openPaid(1, { sid: other }),
  ];
  await pass(60_000);
  pages.push(open(late));
  expect(pages.map((page) => page.bye())).toEqual([
    "ticket_used",
    "ticket_invalid",
    "ticket_invalid",
    "ticket_invalid",
    "ticket_invalid",
    "ticket_invalid",
    "ticket_expired",
  ]);
  expect(new Set(pages.map((page) => page.closedWith()))).toEqual(new Set([4401]));
  expect(platform.ofKind("start")).toHaveLength(1);
  expect(worker.received.filter((type) => type === "create")).toHaveLength(1);
});

// [test:game-server/fr-005-twice#1]
it("admits one of two connections that bring the same ticket at the same time", async () => {
  const { openPage, sign, platform } = startPlayStandIn();
  const ticket = sign();
  const pages = [openPage(), openPage()];
  for (const page of pages) page.hello({ mode: "paid", ticket });
  await pass();
  expect(pages.map((page) => page.received[0])).toMatchObject([
    { type: "welcome" },
    { type: "bye", reason: "ticket_used" },
  ]);
  expect(platform.ofKind("start")).toHaveLength(1);
});

// [test:game-server/fr-005-unconfirmed#1]
it("begins no game if the platform does not confirm the start within 10 seconds", async () => {
  const { openPaid, platform, worker } = startPlayStandIn();
  platform.answer = () => answerWith(503, "unavailable");
  const page = openPaid();
  await pass(9999);
  expect(page.received).toEqual([]);
  expect(platform.ofKind("start").length).toBeGreaterThan(1);
  await pass(1);
  expect([page.bye(), page.closedWith()]).toEqual(["unavailable", 4503]);

  // Nothing is repeated without a page that waits.
  const attempts = platform.reports.length;
  await pass(120_000);
  expect(platform.reports).toHaveLength(attempts);
  expect(worker.received).toEqual([]);
});

/** A platform that confirms the start 11 seconds after it was asked for the first time. */
function confirmLate(platform: ReturnType<typeof startPlayStandIn>["platform"]): void {
  let isConfirmed = false;
  setTimeout(() => {
    isConfirmed = true;
  }, 11_000);
  platform.answer = ({ kind }) => {
    if (kind !== "start" || isConfirmed) return undefined;
    return new Promise((resolve) => {
      setTimeout(() => resolve(answerWith(200, startAnswer)), 11_000 - performance.now() + began);
    });
  };
  const began = performance.now();
}

const startAnswer = {
  remainingSeconds: 859,
  offerSeconds: 769,
  leaseSeconds: 60,
  renewEverySeconds: 10,
  disconnectSeconds: 60,
  maxContinues: 2,
};

// [test:game-server/fr-005-late#1]
describe("A start that is confirmed after 11 seconds", () => {
  it.each(["start", "resume"] as const)(
    "creates no game, until a new ticket to %s comes at second 20",
    async (purpose) => {
      const { openPaid, platform, worker } = startPlayStandIn();
      confirmLate(platform);
      const page = openPaid();
      await pass(20_000);
      expect(page.bye()).toBe("unavailable");
      expect(worker.received).toEqual([]);
      expect(platform.ofKind("lease")).toEqual([]);

      const next = openPaid(purpose);
      await pass();
      expect(next.received).toMatchObject([
        { type: "welcome", resumed: false, view: { count: 0 } },
      ]);
      await pass(10_000);
      expect(platform.ofKind("lease")).not.toEqual([]);
    },
  );

  it("creates no game either if the page has left before", async () => {
    const { openPaid, platform, worker } = startPlayStandIn();
    platform.answer = ({ kind }) =>
      kind === "start"
        ? new Promise((resolve) => {
            setTimeout(() => resolve(answerWith(200, startAnswer)), 3000);
          })
        : undefined;
    const page = openPaid();
    await pass(1000);
    page.lose();
    await pass(30_000);
    expect(worker.received).toEqual([]);
    expect(platform.ofKind("lease")).toEqual([]);
  });

  it("is forgotten 60 seconds after the latest attempt", async () => {
    const { openPaid, platform } = startPlayStandIn();
    confirmLate(platform);
    openPaid();
    await pass(60_000);
    const page = openPaid("resume");
    expect([page.bye(), page.closedWith()]).toEqual(["unknown_session", 4404]);
    expect(platform.ofKind("lease")).toEqual([]);
  });
});

describe("A start", () => {
  it("is repeated by a second page, which takes the place of the first one", async () => {
    const { openPaid, platform } = startPlayStandIn();
    platform.answer = () => answerWith(503, "unavailable");
    const first = openPaid();
    await pass(500);
    platform.answer = () => undefined;
    const second = openPaid();
    await pass();
    expect(first.bye()).toBe("replaced");
    expect(second.ofType("welcome")).toHaveLength(1);
  });

  it.each([
    [409, "session_closed", "session_closed"],
    [409, "wrong_instance", "unknown_session"],
    [404, "not_found", "unknown_session"],
    [401, "invalid_credential", "unavailable"],
  ])("that the platform refuses with %i %s ends with %s", async (status, code, reason) => {
    const { openPaid, platform, worker } = startPlayStandIn();
    platform.answer = () => answerWith(status, code);
    const page = openPaid();
    await pass();
    expect(page.bye()).toBe(reason);
    expect(platform.reports).toHaveLength(1);
    expect(worker.received).not.toContain("create");
  });

  it("is a failure if the worker is gone when the confirmation arrives", async () => {
    const { openPaid, platform, worker } = startPlayStandIn();
    const page = openPaid();
    worker.fail("module_crash");
    await pass();
    expect(page.bye()).toBe("failed");
    expect(platform.ofKind("failure")).toMatchObject([{ body: { reason: "module_crash" } }]);
  });

  it("ends without a game if the player leaves before it is confirmed", async () => {
    const { openPaid, platform, worker } = startPlayStandIn();
    platform.answer = () => answerWith(503, "unavailable");
    const page = openPaid();
    page.send({ type: "exit" });
    platform.answer = () => undefined;
    await pass(30_000);
    expect(page.bye()).toBe("unavailable");
    expect(worker.received).toEqual([]);
  });
});

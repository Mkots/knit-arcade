import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { answerWith, pass, startPlayStandIn, stayFor } from "./stand-ins.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

// [test:game-server/fr-016#1]
it("renews the lease every 10 seconds from the beginning of the game until the result is accepted", async () => {
  const { openPaid, platform } = startPlayStandIn();
  const page = openPaid();
  await pass();
  await stayFor(page, 60_000);
  const leases = platform.ofKind("lease");
  expect([6, 7]).toContain(leases.length);
  leases.slice(1).forEach(({ at }, index) => {
    expect(at - (leases[index]?.at ?? 0)).toBeCloseTo(10_000, -1);
  });
  expect(leases.map(({ body }) => body["sequence"])).toEqual(leases.map((_, index) => index + 1));
  expect(leases[0]?.body).toMatchObject({ phase: "running", continuesApplied: 0 });

  platform.answer = ({ kind }) => (kind === "result" ? answerWith(503, "unavailable") : undefined);
  page.command(1, { kind: "win" });
  await pass(30_000);
  expect(platform.ofKind("lease").length).toBeGreaterThanOrEqual(leases.length + 2);
  platform.answer = () => undefined;
  await pass(20_000);
  const { length } = platform.ofKind("lease");
  await pass(60_000);
  expect(platform.ofKind("lease")).toHaveLength(length);
});

// [test:game-server/fr-016-closed#1]
it("ends the game without a result if the platform has closed the session", async () => {
  const { openPaid, platform, worker } = startPlayStandIn();
  const page = openPaid();
  await pass();
  platform.answer = () => answerWith(409, "session_closed");
  await pass(10_000);
  expect(page.received.slice(1)).toEqual([{ type: "bye", reason: "session_closed" }]);
  expect(page.closedWith()).toBe(4409);
  expect(worker.received.at(-1)).toBe("drop");
  const { length } = platform.reports;
  await pass(60_000);
  expect(platform.reports).toHaveLength(length);
  expect(platform.ofKind("result")).toEqual([]);
});

describe("A renewal", () => {
  it("that is refused after the end is the last one, and the player keeps the result", async () => {
    const { openPaid, platform } = startPlayStandIn();
    const page = openPaid();
    await pass();
    platform.answer = ({ kind }) =>
      kind === "lease" ? answerWith(409, "session_closed") : answerWith(503, "unavailable");
    page.command(1, { kind: "win" });
    await pass(10_000);
    const { length } = platform.ofKind("lease");
    await pass(30_000);
    expect(platform.ofKind("lease")).toHaveLength(length);
    expect(platform.ofKind("failure")).toEqual([]);
    expect(openPaid("resume").received).toMatchObject([{ type: "ended" }, { type: "bye" }]);
  });

  it("says that the game is paused", async () => {
    const { openPaid, platform } = startPlayStandIn();
    const page = openPaid();
    await pass();
    page.lose();
    await pass(20_000);
    expect(platform.ofKind("lease").at(-1)?.body).toMatchObject({ phase: "paused" });
  });

  it("without an answer is repeated sooner", async () => {
    const { openPaid, platform } = startPlayStandIn();
    openPaid();
    await pass();
    platform.answer = () => answerWith(503, "unavailable");
    await pass(10_000 + 1200 + 2400);
    expect(platform.ofKind("lease").length).toBeGreaterThanOrEqual(3);
  });

  it.each([
    [404, "not_found", "unknown_session", 0],
    [409, "wrong_instance", "unknown_session", 0],
    [400, "invalid_request", "failed", 1],
  ])("that is refused with %i %s ends the game", async (status, code, reason, failures) => {
    const { openPaid, platform } = startPlayStandIn();
    const page = openPaid();
    await pass();
    platform.answer = ({ kind }) => (kind === "lease" ? answerWith(status, code) : undefined);
    await pass(10_000);
    expect(page.bye()).toBe(reason);
    expect(platform.ofKind("failure")).toHaveLength(failures);
  });

  it("with a wrong credential raises one alarm in a minute, and the game goes on", async () => {
    const { openPaid, platform, lines } = startPlayStandIn();
    const page = openPaid();
    await pass();
    platform.answer = () => answerWith(401, "invalid_credential");
    await pass(15_000);
    page.send({ type: "ping" });
    await pass(15_000);
    expect(page.closedWith()).toBeUndefined();
    expect(platform.ofKind("lease").length).toBeGreaterThan(1);
    expect(lines.filter((line) => line.includes("refuses the credential"))).toHaveLength(1);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { answerWith, pass, SESSION_ID, SILENCE, startPlayStandIn } from "./stand-ins.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

async function win(standIn: ReturnType<typeof startPlayStandIn>) {
  const page = standIn.openPaid();
  await pass();
  page.command(1, { kind: "add", amount: 42 });
  await pass(1500);
  page.command(2, { kind: "win" });
  await pass();
  return page;
}

const isRefused = (kind: string, status: number, code: string) => (report: { kind: string }) =>
  report.kind === kind ? answerWith(status, code) : undefined;

// [test:game-server/fr-015#1]
it("reports the result of a paid session with all its fields", async () => {
  const standIn = startPlayStandIn();
  await win(standIn);
  const { reports } = standIn.platform;
  expect(reports.at(-1)).toEqual({
    id: SESSION_ID,
    kind: "result",
    authorization: expect.stringMatching(/^Bearer .+/),
    at: expect.any(Number),
    body: {
      instanceId: reports[0]?.body["instanceId"],
      resultId: expect.stringMatching(/^[\da-f-]{36}$/),
      outcome: "completed",
      score: 42,
      performance: 500,
      continuesApplied: 0,
      durationMs: 1500,
      metrics: { additions: 1 },
    },
  });
  expect(reports.at(-1)?.body["resultId"]).not.toBe(reports[0]?.body["instanceId"]);
});

// [test:game-server/fr-015-outage#1]
it("shows the result at once and delivers it once the platform is back after 2 minutes", async () => {
  const standIn = startPlayStandIn();
  const { platform } = standIn;
  let accepted = 0;
  const page = standIn.openPaid();
  await pass();
  platform.answer = () => answerWith(503, "unavailable");
  page.command(1, { kind: "win" });
  await pass();
  expect(page.ofType("ended")).toHaveLength(1);
  await pass(120_000);
  platform.answer = ({ kind }) => {
    if (kind === "result") accepted += 1;
    return undefined;
  };
  // The longest pause with its random part.
  await pass(36_000);
  expect(accepted).toBe(1);
  const results = platform.ofKind("result");
  expect(results.length).toBeGreaterThan(5);
  expect(new Set(results.map(({ body }) => JSON.stringify(body))).size).toBe(1);
  // Until then, the session has to stay alive.
  expect(platform.ofKind("lease").length).toBeGreaterThan(10);
  const { length } = platform.reports;
  await pass(60_000);
  expect(platform.reports).toHaveLength(length);
});

// [test:game-server/fr-015-refused#1]
it("reports a session as failed once if the platform refuses its result as implausible", async () => {
  const standIn = startPlayStandIn();
  standIn.platform.answer = isRefused("result", 422, "invalid_result");
  await win(standIn);
  await pass(120_000);
  expect(standIn.platform.ofKind("result")).toHaveLength(1);
  expect(standIn.platform.ofKind("failure")).toMatchObject([
    { id: SESSION_ID, body: { reason: "module_crash" } },
  ]);
  expect(standIn.lines.join("\n")).toContain('"code":"invalid_result"');
  expect(standIn.openPaid("resume").bye()).toBe("unknown_session");
});

describe("A result", () => {
  it("is given up after 15 minutes, with an error in the log", async () => {
    const standIn = startPlayStandIn();
    standIn.platform.answer = ({ kind }) =>
      kind === "result" ? answerWith(500, "internal_error") : undefined;
    await win(standIn);
    await pass(14 * 60_000);
    const { length } = standIn.platform.ofKind("result");
    expect(standIn.lines.join("\n")).not.toContain("report given up");
    await pass(60_000);
    expect(standIn.platform.ofKind("result").length).toBeGreaterThan(length);
    expect(standIn.lines.join("\n")).toContain("report given up");
    const all = standIn.platform.reports.length;
    await pass(10 * 60_000);
    expect(standIn.platform.reports).toHaveLength(all);
    expect(standIn.openPaid("resume").bye()).toBe("unknown_session");
  });

  it("is sent again after 5 seconds without an answer", async () => {
    const standIn = startPlayStandIn();
    standIn.platform.answer = ({ kind }) => (kind === "result" ? SILENCE : undefined);
    await win(standIn);
    await pass(4999);
    expect(standIn.platform.ofKind("result")).toHaveLength(1);
    await pass(1 + 1200);
    expect(standIn.platform.ofKind("result")).toHaveLength(2);
  });

  it.each([
    [409, "session_closed", 40],
    [404, "not_found", 40],
    [409, "idempotency_conflict", 50],
    [401, "invalid_credential", 50],
  ])("that is refused with %i %s is dropped", async (status, code, level) => {
    const standIn = startPlayStandIn();
    standIn.platform.answer = isRefused("result", status, code);
    await win(standIn);
    await pass(60_000);
    expect(standIn.platform.ofKind("result")).toHaveLength(1);
    expect(standIn.platform.ofKind("failure")).toEqual([]);
    expect(standIn.lines.join("\n")).toMatch(
      new RegExp(`"level":${level},.*"code":"${code}","msg":"result refused"`),
    );
  });
});

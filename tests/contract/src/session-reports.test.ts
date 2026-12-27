import {
  sessionFailureReportSchema,
  sessionLeaseAnswerSchema,
  sessionLeaseReportSchema,
  sessionResultReportSchema,
  sessionStartAnswerSchema,
  sessionStartReportSchema,
} from "@knit-arcade/contracts";
import { describe, expect, it } from "vitest";

const instanceId = "0199d2a0-1111-7000-8000-000000000001";
const result = {
  instanceId,
  resultId: "0199d2b2-2222-7000-8000-000000000002",
  outcome: "defeated",
  score: 1728,
  performance: 720,
  continuesApplied: 1,
  durationMs: 84_200,
  metrics: { stars: 14 },
};
const lease = { instanceId, sequence: 3, phase: "running", continuesApplied: 0 };
const names = (count: number) =>
  Object.fromEntries(Array.from({ length: count }, (_, index) => [`metric${index}`, 0.5]));

describe("The report of a start", () => {
  it("has the instance and the full version of the rules", () => {
    const report = { instanceId, moduleVersion: "1.4.2" };
    expect(sessionStartReportSchema.parse({ ...report, unknown: true })).toEqual(report);
  });

  it.each([{ instanceId: "first" }, { moduleVersion: "1.4" }, { moduleVersion: "v1.4.2" }])(
    "is refused with %o",
    (change) => {
      const report = { instanceId, moduleVersion: "1.4.2", ...change };
      expect(sessionStartReportSchema.safeParse(report).success).toBe(false);
    },
  );

  it("can be answered after the time for playing has passed", () => {
    const answer = {
      remainingSeconds: -4,
      offerSeconds: 0,
      leaseSeconds: 26,
      renewEverySeconds: 10,
      disconnectSeconds: 60,
      maxContinues: 2,
    };
    expect(sessionStartAnswerSchema.parse(answer)).toEqual(answer);
  });
});

describe("A lease", () => {
  it.each([
    lease,
    { ...lease, phase: "paused" },
    { ...lease, phase: "awaiting_continue", offer: { number: 1 } },
  ])("is accepted as %o", (report) => {
    expect(sessionLeaseReportSchema.parse(report)).toEqual(report);
  });

  it.each([
    { phase: "over" },
    { phase: "awaiting_continue" },
    { phase: "awaiting_continue", offer: { number: 3 } },
    { sequence: 0.5 },
    { continuesApplied: 3 },
  ])("is refused with %o", (change) => {
    expect(sessionLeaseReportSchema.safeParse({ ...lease, ...change }).success).toBe(false);
  });

  it("is answered with an offer or without one", () => {
    const offer = { number: 1, buySeconds: 30, holdSeconds: 35 };
    expect(sessionLeaseAnswerSchema.parse({ leaseSeconds: 60, offer })).toEqual({
      leaseSeconds: 60,
      offer,
    });
    expect(sessionLeaseAnswerSchema.safeParse({ leaseSeconds: 60 }).success).toBe(false);
  });
});

describe("A result", () => {
  it.each([
    {},
    { score: 0, performance: 0, continuesApplied: 0, durationMs: 0, metrics: {} },
    { outcome: "completed", performance: 1000, continuesApplied: 2, durationMs: 900_000 },
    { metrics: { ...names(19), ["n".repeat(40)]: -1 } },
  ])("is accepted with %o", (change) => {
    expect(sessionResultReportSchema.parse({ ...result, ...change })).toEqual({
      ...result,
      ...change,
    });
  });

  it.each([
    { resultId: undefined },
    { outcome: "won" },
    { score: -1 },
    { score: 1.5 },
    { performance: 1001 },
    { performance: "720" },
    { continuesApplied: 3 },
    { durationMs: 900_001 },
    { metrics: names(21) },
    { metrics: { ["n".repeat(41)]: 1 } },
    { metrics: { stars: "14" } },
  ])("is refused with %o", (change) => {
    expect(sessionResultReportSchema.safeParse({ ...result, ...change }).success).toBe(false);
  });
});

const readFailure = (reason: string) =>
  sessionFailureReportSchema.safeParse({ instanceId, reason });

it("accepts only the known reasons of a failure", () => {
  for (const reason of ["module_crash", "module_unresponsive", "server_shutdown"]) {
    expect(readFailure(reason).success).toBe(true);
  }
  // The platform finds these itself.
  for (const reason of ["lease_expired", "not_started"])
    expect(readFailure(reason).success).toBe(false);
});

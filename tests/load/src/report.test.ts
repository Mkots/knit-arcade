import { describe, expect, it } from "vitest";

import type { RunRecord } from "./phases.ts";
import { judgeRun, judgeValidity, type Measured } from "./report.ts";
import type { Sample } from "./samples.ts";
import { demo, first, good, idle, play, read, record } from "./stand-ins.ts";

const change = (changes: Partial<RunRecord>): Measured => ({
  ...good,
  record: { ...record, ...changes },
});
const findMissed = (measured: Measured): string[] =>
  judgeRun(measured)
    .filter(({ met }) => !met)
    .map(({ name }) => name);

describe("The report of a load run", () => {
  it("misses nothing in a good run", () => {
    expect(findMissed(good)).toEqual([]);
    expect(judgeValidity(good).every(({ met }) => met)).toBe(true);
  });

  it("names the phase in which an answer was slow", () => {
    const slow: Sample = { measure: "command", at: 7500, ms: 250, outcome: "answered" };
    expect(findMissed({ ...good, samples: [...good.samples, slow] })).toEqual([
      "command, 95th percentile, after the overload",
      "command, 99th percentile, after the overload",
    ]);
  });

  it("notices a player of the burst who was charged twice or saw nothing", () => {
    const twice = [...record.sessions, play(first, 2500)];
    expect(findMissed(change({ sessions: twice }))).toEqual(["players of the burst charged once"]);
    const late = record.sessions.map((owned) =>
      owned.player === first && owned.session.chargedAt === 2000
        ? play(first, 2000, { startedAt: 5001 })
        : owned,
    );
    expect(findMissed(change({ sessions: late }))).toEqual([
      "players of the burst with a first state in 3 seconds",
    ]);
  });

  it("notices a slow refusal, a lost session, a restart and a refusal without a limit", () => {
    expect(findMissed(change({ demos: [demo("demo_limit", 1001)] }))).toEqual(["slowest refusal"]);
    const lost = [...record.sessions, play(idle, 4000, { lostAt: 5500 })];
    expect(findMissed(change({ sessions: lost }))).toEqual(["sessions lost in the overload"]);
    const demos = [demo("demo_limit"), demo("connection_lost")];
    expect(findMissed(change({ demos }))).toEqual(["demos refused without a limit"]);
    const readings = [...good.readings, read(5600, "later")];
    expect(findMissed({ ...good, readings })).toEqual(["restarts of api in the overload"]);
  });

  it("notices who stays open, starts late or does not come back after the kill", () => {
    const closings = [{ id: "a", state: "active", closedAfterMs: undefined }];
    expect(findMissed(change({ kill: { ...record.kill, closings } }))).toEqual([
      "last open session closed after the kill",
    ]);
    const without = record.sessions.filter(
      ({ player, session }) => player !== idle || session.chargedAt < record.kill.at,
    );
    expect(findMissed(change({ sessions: without }))).toEqual([
      "first start of an idle player",
      "players who play again after the kill",
    ]);
    const late = [...without, play(idle, 245_000)];
    expect(findMissed(change({ sessions: late }))).toEqual(["first start of an idle player"]);
  });

  it("notices differences in the ledger and charges that nobody knows", () => {
    expect(findMissed({ ...good, breaches: 1, unknownSessions: 1 })).toEqual([
      "differences between sessions, ledger and balances",
      "charged sessions that no player knows",
    ]);
  });

  it("allows a charge without an answer only for a start that got none", () => {
    const start = { measure: "start", at: 4500, ms: 10_000, outcome: "failed" } as const;
    const timeout: Sample = { ...start, code: "timeout" };
    const unanswered = [...good.samples, timeout];
    expect(findMissed({ ...good, unknownSessions: 1, samples: unanswered })).toEqual([]);
    // This one was told about its session, and then lost the Game Server.
    const lost = play(idle, 4400, { startedAt: undefined, lostAt: 4500 });
    const measured = { ...change({ sessions: [...record.sessions, lost] }), unknownSessions: 1 };
    const samples: Sample[] = [...good.samples, { ...start, code: "connection_lost" }];
    expect(findMissed({ ...measured, samples })).toEqual(["charged sessions that no player knows"]);
  });

  it("does not count an overload that refused nobody", () => {
    const calm = { ...change({ demos: [demo(undefined)] }), samples: [] };
    const missed = judgeValidity(calm).filter(({ met }) => !met);
    expect(missed.map(({ name }) => name)).toEqual([
      "paid sessions refused in the overload",
      "demos refused in the overload",
    ]);
  });
});

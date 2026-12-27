import type { RunRecord } from "./phases.ts";
import type { OwnedSession } from "./population.ts";
import { judgeResources, type Reading } from "./resources.ts";
import {
  type Judgement,
  judgeFailures,
  judgeTimes,
  type Phase,
  type Sample,
  selectPhase,
} from "./samples.ts";
import { judgePunctuality } from "./verdict.ts";

const FIRST_STATE_MS = 3000;
const REFUSED_WITHIN_MS = 1000;
const CLOSED_WITHIN_MS = 150_000;
const PLAYS_AGAIN_WITHIN_MS = 30_000;
/** The limits of the Game Server for guests, and nothing else, may refuse a demo. */
const DEMO_LIMITS: ReadonlySet<string | undefined> = new Set(["demo_limit", "server_full"]);

/** What a run left behind. */
export interface Measured {
  readonly record: RunRecord;
  readonly samples: readonly Sample[];
  readonly delays: readonly number[];
  readonly readings: readonly Reading[];
  /** Differences between sessions, ledger and balances. */
  readonly breaches: number;
  /** Sessions that were charged, although no player was told so. */
  readonly unknownSessions: number;
}

/** What has to hold before the run says anything, next to the conditions of the environment. */
export function judgeValidity({ record, samples, delays }: Measured): Judgement[] {
  const demos = record.demos.filter(({ refused }) => DEMO_LIMITS.has(refused));
  return [
    judgePunctuality(delays),
    atLeast("paid sessions refused in the overload", listFull(record, samples).length, 1),
    atLeast("demos refused in the overload", demos.length, 1),
  ];
}

/** Compares everything that was measured with the limits of the specification. */
export function judgeRun(measured: Measured): Judgement[] {
  const { record, samples, readings, breaches, unknownSessions } = measured;
  const steady = selectPhase(samples, record.steady);
  return [
    ...judgeTimes(steady),
    judgeFailures(steady),
    ...judgeResources(selectReadings(readings, record.steady)),
    ...judgeBurst(record),
    ...judgeAgain("after the burst", samples, record.afterBurst),
    ...judgeOverload(measured),
    ...judgeAgain("after the overload", samples, record.afterOverload),
    ...judgeRecovery(record),
    ...judgeAgain("after the kill", samples, record.recovered),
    atMost("differences between sessions, ledger and balances", breaches, 0),
    atMost(
      "charged sessions that no player knows",
      unknownSessions,
      countUnanswered(record, samples),
    ),
  ];
}

/**
 * Starts whose answer never came. They count as failures, but the platform may have charged them. A page would ask again with the
 * same key.
 */
function countUnanswered({ sessions }: RunRecord, samples: readonly Sample[]): number {
  const failed = samples.filter(
    ({ measure, code }) =>
      measure === "start" && (code === "timeout" || code === "connection_lost"),
  ).length;
  // These players had their answer, and lost the Game Server.
  const known = sessions.filter(
    ({ session }) => session.startedAt === undefined && session.lostAt !== undefined,
  ).length;
  return Math.max(0, failed - known);
}

function judgeBurst({ burst, sessions }: RunRecord): Judgement[] {
  const { players, releasedAt } = burst;
  const own = players.map((player) =>
    sessions.filter(
      (owned) =>
        owned.player === player &&
        isWithin(owned.session.chargedAt, { from: releasedAt, to: releasedAt + FIRST_STATE_MS }),
    ),
  );
  const chargedOnce = own.filter(({ length }) => length === 1).length;
  const playing = own.filter((found) =>
    found.some(({ session }) => (session.startedAt ?? Infinity) - releasedAt <= FIRST_STATE_MS),
  ).length;
  return [
    atLeast("players of the burst charged once", chargedOnce, players.length),
    atLeast("players of the burst with a first state in 3 seconds", playing, players.length),
  ];
}

function judgeOverload({ record, samples, readings }: Measured): Judgement[] {
  const { overload, demos, sessions } = record;
  const refused = listFull(record, samples);
  const refusedDemos = demos.filter((demo) => demo.refused !== undefined);
  const slowest = Math.max(0, ...[...refused, ...refusedDemos].map(({ ms }) => ms));
  const failedStarts = selectPhase(samples, overload).filter(
    ({ measure, outcome }) => measure === "start" && outcome === "failed",
  );
  const lost = sessions.filter(({ session }) => isWithin(session.lostAt, overload));
  return [
    { ...atMost("slowest refusal", slowest, REFUSED_WITHIN_MS), unit: "ms" },
    atMost("starts without an answer in the overload", failedStarts.length, 0),
    atMost(
      "demos refused without a limit",
      refusedDemos.filter((demo) => !DEMO_LIMITS.has(demo.refused)).length,
      0,
    ),
    atMost("sessions lost in the overload", lost.length, 0),
    ...judgeResources(selectReadings(readings, overload))
      .filter(({ name }) => name.startsWith("restarts"))
      .map((judgement) => rename(judgement, `${judgement.name} in the overload`)),
  ];
}

function judgeRecovery({ kill, sessions, players, recovered }: RunRecord): Judgement[] {
  const slowest = Math.max(
    0,
    ...kill.closings.map(({ closedAfterMs = Infinity }) => closedAfterMs),
  );
  const startsAgain = (owned: OwnedSession): boolean =>
    (owned.session.startedAt ?? 0) >= kill.readyAt;
  const again = sessions.filter(startsAgain);
  const first = again.find(({ player }) => player === kill.idle)?.session.startedAt ?? Infinity;
  const playing = players.filter((player) =>
    again.some((owned) => owned.player === player && (owned.session.startedAt ?? 0) < recovered.to),
  );
  return [
    atLeast("sessions open at the kill", kill.closings.length, 1),
    {
      ...atMost("last open session closed after the kill", finite(slowest), CLOSED_WITHIN_MS),
      unit: "ms",
    },
    {
      ...atMost(
        "first start of an idle player",
        finite(first - kill.readyAt),
        PLAYS_AGAIN_WITHIN_MS,
      ),
      unit: "ms",
    },
    atLeast("players who play again after the kill", playing.length, players.length),
  ];
}

function judgeAgain(when: string, samples: readonly Sample[], phase: Phase): Judgement[] {
  return judgeTimes(selectPhase(samples, phase)).map((judgement) =>
    rename(judgement, `${judgement.name}, ${when}`),
  );
}

function rename(judgement: Judgement, name: string): Judgement {
  return { ...judgement, name };
}

/** The starts that the platform refused because too many paid sessions were open. */
function listFull({ overload }: RunRecord, samples: readonly Sample[]): Sample[] {
  return selectPhase(samples, overload).filter(
    ({ measure, code }) => measure === "start" && code === "arena_full",
  );
}

function selectReadings(readings: readonly Reading[], phase: Phase): Reading[] {
  return readings.filter(({ at }) => isWithin(at, phase));
}

function isWithin(at: number | undefined, { from, to }: Phase): boolean {
  return at !== undefined && at >= from && at < to;
}

/** A file cannot hold what never happened. */
function finite(ms: number): number {
  return Math.min(ms, Number.MAX_SAFE_INTEGER);
}

function atLeast(name: string, value: number, limit: number): Judgement {
  return { name, unit: "times", value, limit, met: value >= limit };
}

function atMost(name: string, value: number, limit: number): Judgement {
  return { name, unit: "times", value, limit, met: value <= limit };
}

export function describeJudgement({ name, value, limit, unit, met }: Judgement): string {
  return `${met ? "met   " : "missed"} ${name}: ${round(value)}, the limit is ${round(limit)} ${unit}`;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

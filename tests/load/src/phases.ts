import { setTimeout as sleep } from "node:timers/promises";

import type { Environment } from "./environment.ts";
import { type Demo, holdDemos } from "./overload.ts";
import type { Player } from "./player.ts";
import { type OwnedSession, type Population, startPopulation } from "./population.ts";
import { type Closing, watchClosing } from "./recovery.ts";
import type { Ask } from "./requests.ts";
import type { Phase, Sample } from "./samples.ts";

/** How long each part of a run lasts, in milliseconds. */
interface Timing {
  readonly ramp: number;
  readonly steady: number;
  readonly afterBurst: number;
  readonly overload: number;
  readonly afterOverload: number;
  /** From the kill to the end. */
  readonly recovery: number;
  /** After the burst and the overload, the limits have to be met again when this time is over. */
  readonly settling: number;
  /** The end of the recovery, in which the limits have to be met again. */
  readonly recovered: number;
}

const MINUTE_MS = 60_000;

export const FULL: Timing = {
  ramp: 2 * MINUTE_MS,
  steady: 10 * MINUTE_MS,
  afterBurst: 2 * MINUTE_MS,
  overload: 2 * MINUTE_MS,
  afterOverload: 3 * MINUTE_MS,
  recovery: 5 * MINUTE_MS,
  settling: MINUTE_MS,
  recovered: MINUTE_MS,
};

/** Shows whether the program works. Its verdict is always invalid. The leases still need their time. */
export const REHEARSAL: Timing = {
  ramp: 20_000,
  steady: 40_000,
  afterBurst: 30_000,
  overload: 40_000,
  afterOverload: 40_000,
  recovery: 4 * MINUTE_MS,
  settling: 15_000,
  recovered: 30_000,
};

const BURST_PLAYERS = 30;
/** They were charged and are not connected when the Game Server is killed. */
const STALLED_PLAYERS = 10;
const CHARGED_BEFORE_KILL_MS = 2000;
const RESTART_AFTER_MS = 10_000;
const CLOSED_WITHIN_MS = 150_000;
const PAUSE_MS = { min: 5000, max: 15_000 } as const;
const RETRY_MS = 10_000;
/** The extra players and guests come during this time. */
const ARRIVAL_MS = 10_000;
const GUESTS = 40;
const POLL_MS = 200;

interface RunOptions {
  readonly environment: Pick<Environment, "web" | "gameServer" | "kill" | "start">;
  readonly ask: Ask;
  readonly players: readonly Player[];
  /** They come only for the overload. */
  readonly extras: readonly Player[];
  readonly timing: Timing;
  /** From 0 to 1. */
  readonly random: () => number;
  readonly createSeed: () => string;
  readonly record: (sample: Sample) => void;
  readonly delay: (ms: number) => void;
  readonly announce: (text: string) => void;
}

/** What happened when, to judge it afterwards. */
export interface RunRecord {
  readonly players: readonly Player[];
  readonly sessions: readonly OwnedSession[];
  readonly steady: Phase;
  readonly burst: { readonly releasedAt: number; readonly players: readonly Player[] };
  readonly afterBurst: Phase;
  readonly overload: Phase;
  readonly demos: readonly Demo[];
  readonly afterOverload: Phase;
  readonly kill: {
    readonly at: number;
    readonly readyAt: number;
    /** How each session ended that was open. */
    readonly closings: readonly Closing[];
    /** Had no open session, and started one as soon as the Game Server was ready. */
    readonly idle: Player;
  };
  readonly recovered: Phase;
}

/** Everything that goes on during a run. The parts of the run change it. */
interface Stage extends RunOptions {
  readonly population: Population;
  readonly start: (players: readonly Player[], rampMs: number) => Population;
  /** Between two sessions, nobody waits during the overload. */
  isCrowded: boolean;
  /** Those who are charged and do not connect until this is resolved. */
  readonly stalled: Map<Player, Promise<void>>;
}

/** The whole load run, from the first player to the last one. */
export async function runPhases(options: RunOptions): Promise<RunRecord> {
  const { players, timing, announce } = options;
  announce("The players arrive");
  const stage = setStage(options);
  const { population } = stage;
  try {
    await sleep(timing.ramp);
    announce("Steady load");
    const steady = await waitFor(timing.steady);
    announce("Burst");
    const burst = await makeBurst(stage);
    announce("Steady load after the burst");
    const afterBurst = await waitFor(timing.afterBurst, timing.settling);
    announce("Overload");
    const { overload, demos, extraSessions } = await makeOverload(stage);
    announce("Steady load after the overload");
    const afterOverload = await waitFor(timing.afterOverload, timing.settling);
    announce("The Game Server is killed");
    const kill = await makeKill(stage);
    const end = kill.at + timing.recovery;
    await sleep(Math.max(0, end - performance.now()));
    announce("Everybody leaves");
    await population.stop();
    return {
      players,
      sessions: [...population.sessions, ...extraSessions],
      steady,
      burst,
      afterBurst,
      overload,
      demos,
      afterOverload,
      kill,
      recovered: { from: end - timing.recovered, to: end },
    };
  } finally {
    await population.stop();
  }
}

function setStage(options: RunOptions): Stage {
  const { environment, ask, players, timing, random, createSeed, record, delay } = options;
  const { web, gameServer } = environment;
  const stalled = new Map<Player, Promise<void>>();
  const start = (chosen: readonly Player[], rampMs: number): Population =>
    startPopulation({
      players: chosen,
      rampMs,
      choosePauseMs: (refused) => {
        if (!stage.isCrowded) return PAUSE_MS.min + (PAUSE_MS.max - PAUSE_MS.min) * random();
        return refused === undefined ? 0 : RETRY_MS;
      },
      dependencies: {
        web,
        gameServer,
        ask,
        createSeed,
        recorder: { record, delay },
        beforeConnection: async (player) => stalled.get(player),
      },
    });
  const stage: Stage = {
    ...options,
    stalled,
    start,
    isCrowded: false,
    population: start(players, timing.ramp),
  };
  return stage;
}

/** Lets the time pass, and gives the part of it after the first `skipped` milliseconds. */
async function waitFor(ms: number, skipped = 0): Promise<Phase> {
  const from = performance.now();
  await sleep(ms);
  return { from: from + skipped, to: performance.now() };
}

// [impl:platform-quality/fr-009#1]
async function makeBurst({ population, players }: Stage): Promise<RunRecord["burst"]> {
  // Players of all games, because they stand in the list one after the other.
  const chosen = players.slice(0, BURST_PLAYERS);
  await population.hold(chosen);
  const releasedAt = performance.now();
  population.release();
  return { releasedAt, players: chosen };
}

// [impl:platform-quality/fr-021#1]
async function makeOverload(stage: Stage) {
  const { environment, extras, players, timing, start } = stage;
  const from = performance.now();
  stage.isCrowded = true;
  const crowd = start(extras, ARRIVAL_MS);
  const guests = holdDemos({
    web: environment.web,
    gameServer: environment.gameServer,
    games: players.slice(0, GUESTS).map(({ game }) => game),
    arrivalMs: ARRIVAL_MS,
    retryMs: RETRY_MS,
  });
  await sleep(timing.overload);
  const overload = { from, to: performance.now() };
  stage.isCrowded = false;
  const [demos] = await Promise.all([guests.stop(), crowd.stop()]);
  return { overload, demos, extraSessions: crowd.sessions };
}

/** Kills the Game Server two seconds after ten stakes were charged, and starts it again. */
// [impl:platform-quality/fr-010#1]
async function makeKill(stage: Stage): Promise<RunRecord["kill"]> {
  const { environment, population, players, stalled, ask } = stage;
  const waiting = players.slice(0, STALLED_PLAYERS);
  const idle = players[STALLED_PLAYERS];
  if (idle === undefined) throw new Error("There are too few players");
  await population.hold([...waiting, idle]);
  const killed = Promise.withResolvers<void>();
  for (const player of waiting) stalled.set(player, killed.promise);
  const heldUntil = performance.now();
  population.release(waiting);
  const countCharged = (): number =>
    population.sessions.filter(
      ({ player, session }) => waiting.includes(player) && session.chargedAt >= heldUntil,
    ).length;
  await waitUntil(() => countCharged() === waiting.length);
  await sleep(CHARGED_BEFORE_KILL_MS);

  const open = population.sessions.filter(({ session }) => session.settledAt === undefined);
  await environment.kill("game-server");
  const at = performance.now();
  killed.resolve();
  stalled.clear();
  const closings = watchClosing(open, { ask, limitMs: CLOSED_WITHIN_MS });
  await sleep(RESTART_AFTER_MS);
  const started = environment.start("game-server");
  const health = new URL("/health/ready", environment.gameServer.replace(/^ws/, "http"));
  await waitUntil(async () => (await fetch(health).catch(() => undefined))?.ok === true);
  const readyAt = performance.now();
  population.release();
  await started;
  return { at, readyAt, idle, closings: await closings };
}

async function waitUntil(isTrue: () => boolean | Promise<boolean>): Promise<void> {
  const deadline = performance.now() + MINUTE_MS;
  // Each question comes after the answer to the one before.
  /* oxlint-disable no-await-in-loop */
  while (!(await isTrue())) {
    if (performance.now() > deadline) throw new Error("Something did not happen within a minute");
    await sleep(POLL_MS);
  }
  /* oxlint-enable no-await-in-loop */
}

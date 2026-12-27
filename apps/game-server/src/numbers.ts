import type { ByeReason } from "@knit-arcade/play-protocol";
import type { Logger } from "pino";

import type { Clock } from "./clock.ts";

const INTERVAL_MS = 60_000;
/** The upper ends of the ranges in which times are counted. A longer time counts as the last one. */
const BORDERS_MS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000] as const;
const LONGEST_MS = 10_000;

/** What happened to one game since its last line. */
export interface GameNumbers {
  readonly countRefusal: (reason: ByeReason) => void;
  /** A session ended without a result. */
  readonly countFailure: () => void;
  readonly countModuleStart: () => void;
  /** The time from the arrival of a command to the moment when its state is sent. */
  readonly countStateDelay: (ms: number) => void;
}

/** What is true at the moment of a line. */
interface PresentNumbers {
  readonly sessions: { readonly paid: number; readonly demo: number };
  /** Results and failures that the platform has not answered yet. */
  readonly waitingReports: number;
}

interface NumbersOptions {
  readonly games: readonly string[];
  readonly clock: Clock;
  readonly logger: Logger;
  readonly describe: (gameId: string) => PresentNumbers;
}

export interface Numbers {
  /** Undefined for a name that is no game, because it comes from a page. */
  readonly of: (gameId: string) => GameNumbers | undefined;
  readonly stop: () => void;
}

/** Counts for each game, and writes one line about it in each minute. Nothing in it belongs to a player. */
// [impl:game-server/fr-020#1]
export function createNumbers({ games, clock, logger, describe }: NumbersOptions): Numbers {
  const counters = new Map(games.map((gameId) => [gameId, createCounter()]));

  const write = (): void => {
    cancel = clock.schedule(write, INTERVAL_MS);
    for (const [gameId, counter] of counters) {
      logger.info({ gameId, ...describe(gameId), ...counter.take() }, "game numbers");
    }
  };
  let cancel = clock.schedule(write, INTERVAL_MS);

  return { of: (gameId) => counters.get(gameId), stop: () => cancel() };
}

function raise<Key>(counts: Map<Key, number>, key: Key): void {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

function createCounter() {
  let refusals = new Map<ByeReason, number>();
  let failures = 0;
  let moduleStarts = 0;
  let delays = new Map<number, number>();
  return {
    countRefusal: (reason: ByeReason): void => raise(refusals, reason),
    countFailure: (): void => {
      failures += 1;
    },
    countModuleStart: (): void => {
      moduleStarts += 1;
    },
    countStateDelay: (ms: number): void =>
      raise(delays, BORDERS_MS.find((border) => ms <= border) ?? LONGEST_MS),
    /** The numbers since the last call. */
    take: () => {
      const taken = {
        refusals: Object.fromEntries(refusals),
        failures,
        moduleStarts,
        commandToStateP95Ms: readPercentile(delays),
      };
      refusals = new Map();
      delays = new Map();
      failures = 0;
      moduleStarts = 0;
      return taken;
    },
  };
}

/** The upper end of the range with the 95th percentile, or null without a time. */
function readPercentile(delays: ReadonlyMap<number, number>): number | null {
  let left = 0.95 * [...delays.values()].reduce((sum, count) => sum + count, 0);
  for (const border of BORDERS_MS) {
    const count = delays.get(border) ?? 0;
    left -= count;
    if (count > 0 && left <= 0) return border;
  }
  return null;
}

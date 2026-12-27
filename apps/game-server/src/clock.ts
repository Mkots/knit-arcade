/** The time of a process. It is an argument everywhere, so that tests can decide it. */
export interface Clock {
  /** Milliseconds that never jump, for durations. */
  readonly now: () => number;
  /** The time of day, for tickets. */
  readonly date: () => Date;
  /** Calls `run` later, unless the returned function is called before. */
  readonly schedule: (run: () => void, delayMs: number) => () => void;
}

/** Looks each function up when it is called, so the fake timers of a test work here too. */
export const systemClock: Clock = {
  now: () => performance.now(),
  date: () => new Date(),
  schedule: (run, delayMs) => {
    const timer = setTimeout(run, Math.max(0, delayMs));
    return () => clearTimeout(timer);
  },
};

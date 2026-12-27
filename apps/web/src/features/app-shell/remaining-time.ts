interface Countdown {
  readonly endsAt: string;
  /** The time of the backend when it answered. */
  readonly now: string;
  /** What a steady clock counted since then. The time of the device is never needed, because it may be wrong. */
  readonly elapsedMs: number;
}

/** Seconds until the end, and 0 afterwards. */
export const remainingSeconds = ({ endsAt, now, elapsedMs }: Countdown): number =>
  Math.max(0, (Date.parse(endsAt) - Date.parse(now) - elapsedMs) / 1000);

import { remainingSeconds } from "../app-shell/remaining-time.ts";

const MINUTE_SECONDS = 60;

interface CountdownOptions {
  readonly endsAt: string;
  /** The time of the backend when it answered. */
  readonly serverTime: string;
  /** The time of the device when the answer arrived. Only the time since then matters, because its clock may be wrong. */
  readonly arrivedAt: number;
  /** Called at once and whenever the number of minutes changes. */
  readonly onChange: (seconds: number) => void;
  /** Called once, at the end. */
  readonly onEnd: () => void;
}

/** Counts down to the end of the day of the backend. Returns how to stop. */
export function startCountdown({
  endsAt,
  serverTime,
  arrivedAt,
  onChange,
  onEnd,
}: CountdownOptions): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const look = (): void => {
    const elapsedMs = Date.now() - arrivedAt;
    const seconds = remainingSeconds({ endsAt, now: serverTime, elapsedMs });
    onChange(seconds);
    if (seconds === 0) {
      onEnd();
      return;
    }
    timer = setTimeout(look, Math.ceil((seconds % MINUTE_SECONDS || MINUTE_SECONDS) * 1000));
  };
  look();
  return () => clearTimeout(timer);
}

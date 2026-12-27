import { setText } from "./elements.ts";

export interface Countdown {
  /** Shows the seconds until then, again and again. */
  readonly start: (endsAt: number, describe: (seconds: number) => string) => void;
  readonly stop: () => void;
}

/** Shows how much time is left in an element. Nobody hears it each second, because the element is no live region. */
export function createCountdown(target: HTMLElement): Countdown {
  let timer: ReturnType<typeof setInterval> | undefined;
  let running: number | undefined;

  const stop = (): void => {
    clearInterval(timer);
    running = undefined;
  };

  return {
    stop,
    start: (endsAt, describe) => {
      if (running === endsAt) return;
      stop();
      running = endsAt;
      const tick = (): void => {
        const seconds = Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
        setText(target, describe(seconds));
      };
      tick();
      timer = setInterval(tick, 1000);
    },
  };
}

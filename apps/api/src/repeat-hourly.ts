import type { Logger } from "pino";

const HOUR_MS = 60 * 60 * 1000;

interface Messages {
  readonly logger: Logger;
  readonly done: string;
  readonly failed: string;
}

/** Does a piece of housekeeping at the start and then every hour. A failure waits for the next hour. */
export function repeatHourly(
  work: () => Promise<object>,
  { logger, done, failed }: Messages,
): { readonly stop: () => Promise<void> } {
  let running: Promise<void> = Promise.resolve();
  const start = (): void => {
    running = work().then(
      (result) => logger.info(result, done),
      (error: unknown) => logger.warn({ err: error }, failed),
    );
  };
  start();
  const timer = setInterval(start, HOUR_MS);
  return {
    stop: async () => {
      clearInterval(timer);
      await running;
    },
  };
}

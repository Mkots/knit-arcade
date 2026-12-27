import type { Logger } from "pino";

import { describeFailure } from "./migration-failure.ts";

interface Work {
  /** Milliseconds between two starts. */
  readonly every: number;
  readonly run: () => Promise<void>;
}

export interface RepeatedWork {
  /** Begins at once. */
  readonly start: () => void;
  /** Resolves when the work in progress has ended. */
  readonly stop: () => Promise<void>;
}

/** Does something in an interval, and never twice at the same time. A failure waits for the next time. */
export function repeatWork(
  { every, run }: Work,
  { logger, failed }: { readonly logger: Logger; readonly failed: string },
): RepeatedWork {
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> | undefined;
  const attempt = async (): Promise<void> => {
    try {
      await run();
    } catch (error) {
      logger.warn({ failure: describeFailure(error) }, failed);
    } finally {
      running = undefined;
    }
  };
  const tick = (): void => {
    running ??= attempt();
  };
  return {
    start: () => {
      if (timer !== undefined) return;
      timer = setInterval(tick, every);
      tick();
    },
    stop: async () => {
      clearInterval(timer);
      timer = undefined;
      await running;
    },
  };
}

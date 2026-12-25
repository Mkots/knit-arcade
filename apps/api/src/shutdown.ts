import type { Logger } from "pino";

interface ShutdownOptions {
  readonly logger: Logger;
  /** The steps in their order. A step that fails does not keep the next ones from running. */
  readonly steps: readonly (() => Promise<unknown>)[];
  readonly exit: (code: number) => void;
  readonly timeoutMs?: number;
}

const SHUTDOWN_TIMEOUT_MS = 10_000;

/** Returns the handler of a stop signal. Only the first call has an effect. */
// [impl:engineering-foundation/fr-006#1]
export function createShutdown(options: ShutdownOptions): () => Promise<void> {
  const { logger, steps, exit, timeoutMs = SHUTDOWN_TIMEOUT_MS } = options;
  let hasStarted = false;

  return async () => {
    if (hasStarted) return;
    hasStarted = true;
    logger.info("shutting down");
    const timer = setTimeout(() => {
      logger.error("shutdown took too long");
      exit(1);
    }, timeoutMs);

    let code = 0;
    for (const step of steps) {
      try {
        // One after the other: requests in progress still need the database.
        // oxlint-disable-next-line no-await-in-loop
        await step();
      } catch (error) {
        logger.error({ err: error }, "a shutdown step failed");
        code = 1;
      }
    }
    clearTimeout(timer);
    exit(code);
  };
}

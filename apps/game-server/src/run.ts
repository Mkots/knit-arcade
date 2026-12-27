import { pino } from "pino";

import { systemClock } from "./clock.ts";
import { readConfig } from "./config.ts";
import { startErrorReports } from "./error-reports.ts";
import { startGameServer } from "./server.ts";

const EXIT_AFTER_MS = 9000;

/** Runs the server until the process is asked to stop. `workerEntry` runs one of these games. */
export async function runGameServer(games: readonly string[], workerEntry: string): Promise<void> {
  const { logLevel, reports, ...settings } = readConfig(process.env);
  const logger = pino({ level: logLevel });
  const closeErrorReports = startErrorReports(reports);
  const server = await startGameServer({
    settings,
    workerEntry,
    games,
    clock: systemClock,
    logger,
  });
  logger.info({ port: server.port, games }, "listening");

  let isStopping = false;
  async function stop(): Promise<void> {
    if (isStopping) return;
    isStopping = true;
    logger.info("shutting down");
    setTimeout(() => {
      logger.error("shutdown took too long");
      process.exit(1);
    }, EXIT_AFTER_MS);
    await server.stop();
    await closeErrorReports();
    process.exit(0);
  }
  process.on("SIGTERM", () => void stop());
  process.on("SIGINT", () => void stop());
}

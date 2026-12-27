import { type DestinationStream, type Logger, pino } from "pino";

/**
 * PostgreSQL describes the values of the row in an error, such as an address that exists already. These fields never reach the
 * log. The code, the constraint and the message remain.
 */
const SENSITIVE = ["err.detail", "err.where", "err.internalQuery", "err.hint"];

export function createLogger(level: string, destination?: DestinationStream): Logger {
  const options = { level, redact: { paths: SENSITIVE, remove: true } };
  return destination === undefined ? pino(options) : pino(options, destination);
}

import type { ErrorEnvelope } from "@knit-arcade/contracts";

/** The envelope of every failure. The message is for developers and reveals nothing internal. */
export function failure(
  code: string,
  message: string,
  requestId: string,
  details?: Readonly<Record<string, unknown>>,
): ErrorEnvelope {
  return { error: { code, message, requestId, ...(details === undefined ? {} : { details }) } };
}

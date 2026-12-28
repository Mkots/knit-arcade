import type { latestVersionSchema, Reason } from "@knit-arcade/contracts";
import type { z } from "zod";

/** The codes of failures, each with the exit code of the process. */
export const EXIT_CODES = {
  unexpected: 1,
  invalid_input: 2,
  unauthorized: 3,
  forbidden: 3,
  not_found: 4,
  conflict: 5,
  refused: 6,
  unavailable: 7,
  unknown_result: 8,
} as const;

export type ErrorCode = keyof typeof EXIT_CODES;

interface ErrorDetails {
  readonly reasons?: readonly Reason[];
  /** Who was faster, for a conflict. */
  readonly latest?: z.infer<typeof latestVersionSchema>;
  /** The identifier of the publication that the failure is about. */
  readonly publication?: string;
}

/** A failure that the user can do something about. */
export class CliError extends Error {
  readonly code: ErrorCode;
  readonly details: ErrorDetails;

  constructor(code: ErrorCode, message: string, details: ErrorDetails = {}) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

/** A change was sent, and nobody knows whether it happened. */
export class LostAnswer extends CliError {
  constructor(message: string, details?: ErrorDetails) {
    super("unknown_result", message, details);
  }
}

export function toCliError(error: unknown): CliError {
  if (error instanceof CliError) return error;
  return new CliError("unexpected", error instanceof Error ? error.message : String(error));
}

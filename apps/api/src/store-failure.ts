import { z } from "zod";

const failureSchema = z.object({ code: z.string().optional(), message: z.string() });

/** Classes 08 (connection), 53 (resources) and 57P (shutdown) of PostgreSQL, and the errors of the network. */
const CODES =
  /^(?:08\w{3}|53\w{3}|57P\d\d|ECONN\w+|EPIPE|ETIMEDOUT|EHOSTUNREACH|ENOTFOUND|EAI_AGAIN)$/;
/** The driver has no code for these. */
const MESSAGES = /connection terminated|timeout exceeded when trying to connect/i;

/** Tells whether PostgreSQL could not be reached, and not that a statement was wrong. */
export function isStoreFailure(error: unknown): boolean {
  if (error instanceof AggregateError) return error.errors.some(isStoreFailure);
  const failure = failureSchema.safeParse(error);
  if (!failure.success) return false;
  return CODES.test(failure.data.code ?? "") || MESSAGES.test(failure.data.message);
}

interface RefusalOptions {
  readonly details?: Readonly<Record<string, unknown>>;
  readonly retryAfterSeconds?: number;
  /** What the log says about it besides the code. Never seen by the caller. */
  readonly logged?: Readonly<Record<string, string>>;
}

type RefusalStatus = 400 | 401 | 403 | 404 | 409 | 410 | 413 | 422 | 429 | 503;

/**
 * An operation that was not carried out, with the stable code for the caller. It is thrown, so that a transaction around it is
 * rolled back whatever module refused.
 */
export class Refusal extends Error {
  override readonly name = "Refusal";
  readonly status: RefusalStatus;
  readonly code: string;
  readonly details: RefusalOptions["details"];
  readonly retryAfterSeconds: number | undefined;
  readonly logged: RefusalOptions["logged"];

  constructor(status: RefusalStatus, code: string, message: string, options: RefusalOptions = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = options.details;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.logged = options.logged;
  }
}

export function unavailable(): Refusal {
  return new Refusal(503, "unavailable", "The operation cannot be carried out at the moment");
}

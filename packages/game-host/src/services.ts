import type {
  MethodName,
  MethodPayloads,
  MethodResults,
  ProtocolErrorCode,
} from "@knit-arcade/game-protocol";

export interface Refusal {
  readonly ok: false;
  readonly code: ProtocolErrorCode;
  readonly message: string;
  readonly retryAfterMs?: number;
}

export type Answer<T> = { readonly ok: true; readonly result: T } | Refusal;

/** What stands behind the methods of a game. A method without a function is answered with `unavailable`. */
export interface GameFunctions {
  /** Whether a command can be passed on right now. */
  readonly isPlaying?: () => boolean;
  readonly methods: {
    readonly [M in MethodName]?: (
      payload: MethodPayloads[M],
    ) => Answer<MethodResults[M]> | Promise<Answer<MethodResults[M]>>;
  };
}

export function succeed<T>(result: T): Answer<T> {
  return { ok: true, result };
}

export function refuse(code: ProtocolErrorCode, message: string, retryAfterMs?: number): Refusal {
  return { ok: false, code, message, ...(retryAfterMs === undefined ? {} : { retryAfterMs }) };
}

export interface Tickets {
  readonly ticket: string;
  /** For a continue that was paid and not applied yet. */
  readonly continueTicket: string | null;
}

/** The paid session of one frame, as the platform sees it. The page knows its identifier, and the game never does. */
export interface PaidSession {
  /** Charges the stake, or finds the session that this choice has charged before. Repeating it charges nothing. */
  readonly begin: () => Promise<
    | ({ readonly status: "open" } & Tickets)
    | { readonly status: "ended" }
    /** `reason` is the code of the platform. */
    | { readonly status: "refused"; readonly reason: string }
  >;
  /** New tickets for the open session. */
  readonly renew: () => Promise<
    | ({ readonly status: "open" } & Tickets)
    | { readonly status: "ended" }
    | { readonly status: "unavailable" }
  >;
  /** Gives the stake of a session back that has not started. */
  readonly cancel: () => Promise<"cancelled" | "not_cancellable" | "unavailable">;
}

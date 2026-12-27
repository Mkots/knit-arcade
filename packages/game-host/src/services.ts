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

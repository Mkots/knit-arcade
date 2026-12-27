import type {
  MethodName,
  MethodPayloads,
  MethodResults,
  ProtocolErrorCode,
} from "@knit-arcade/game-protocol";

import type { DeclineReason, PurchaseKind } from "./purchases.ts";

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

/** The saved games of the signed-in player. `gameId` is always the game of the frame, whatever its messages contain. */
export interface SavedGames {
  readonly load: (gameId: string) => Promise<Answer<MethodResults["storage.load"]>>;
  readonly save: (
    gameId: string,
    save: MethodPayloads["storage.save"],
  ) => Promise<Answer<MethodResults["storage.save"]>>;
}

/** The quests and achievements of the signed-in player for the game of the frame. */
export type ListProgress = () => Promise<Answer<MethodResults["progress.list"]>>;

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
  /** What the player would pay right now, and the way to do it. It charges nothing itself. */
  readonly quote: (kind: PurchaseKind) => Promise<
    | {
        readonly status: "offered";
        readonly price: number;
        readonly balance: number;
        /** Pays once for each key, however often it is called. */
        readonly buy: (
          key: string,
          signal: AbortSignal,
        ) => Promise<
          /** For the continue, or the start of the new session. Null if a repeated answer finds it used. */
          | { readonly status: "bought"; readonly ticket: string | null }
          | { readonly status: "declined"; readonly reason: DeclineReason }
          /** Nobody knows whether it was paid. */
          | { readonly status: "unanswered" }
        >;
      }
    /** The platform does not know yet that the game was lost or has ended. */
    | { readonly status: "pending" }
    | { readonly status: "declined"; readonly reason: DeclineReason }
  >;
}

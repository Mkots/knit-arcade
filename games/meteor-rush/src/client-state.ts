import type { PlayEventPayload, PurchaseKind, PurchaseResult } from "@knit-arcade/game-sdk";
import { type MeteorView, meteorViewSchema } from "@knit-arcade/meteor-rush-server/messages";

export type Phase =
  /** Everything before the first state. */
  | "loading"
  | "playing"
  | "paused"
  /** The run was lost, and a continue is offered. */
  | "offer"
  | "ended"
  /** Ended by a technical failure. */
  | "failed"
  /** There is no arcade around the game. */
  | "no-page"
  /** The rules send something that this client does not understand. */
  | "outdated";

export type DeclineReason = Extract<PurchaseResult, { status: "declined" }>["reason"];

type Purchase =
  | { readonly status: "none" }
  | { readonly status: "asking"; readonly kind: PurchaseKind }
  | { readonly status: "declined"; readonly kind: PurchaseKind; readonly reason: DeclineReason };

export interface ClientState {
  readonly phase: Phase;
  readonly mode: "paid" | "demo";
  /** The latest view and the one before it. The field is drawn between both. */
  readonly view: MeteorView | undefined;
  readonly viewBefore: MeteorView | undefined;
  /** When the latest view arrived. */
  readonly viewAt: number;
  /** When the pause is over, and when the offer. */
  readonly pausedUntil: number;
  readonly offeredUntil: number;
  readonly isAskedToLeave: boolean;
  /** The player confirmed to leave or to end, and the end has not arrived yet. */
  readonly isLeaving: boolean;
  /** Whether a command was sent, so that the player knows the controls. */
  readonly hasSteered: boolean;
  readonly purchase: Purchase;
  readonly result: PlayEventPayload<"ended"> | undefined;
}

type Named<Name extends "started" | "paused" | "continue_offered" | "ended"> = {
  readonly type: Name;
  readonly payload: PlayEventPayload<Name>;
};

export type ClientEvent =
  | Named<"started">
  | Named<"paused">
  | Named<"continue_offered">
  | Named<"ended">
  | { readonly type: "state"; readonly view: unknown }
  | { readonly type: "resumed" }
  | { readonly type: "disconnected" }
  | { readonly type: "steered" }
  | { readonly type: "leave_asked" }
  | { readonly type: "leave_dismissed" }
  | { readonly type: "leave_confirmed" }
  | { readonly type: "leave_failed" }
  | { readonly type: "purchase_asked"; readonly kind: PurchaseKind }
  | {
      readonly type: "purchase_answered";
      readonly kind: PurchaseKind;
      readonly result: PurchaseResult;
    };

const NO_PURCHASE: Purchase = { status: "none" };

export const startState: ClientState = {
  phase: "loading",
  mode: "demo",
  view: undefined,
  viewBefore: undefined,
  viewAt: 0,
  pausedUntil: 0,
  offeredUntil: 0,
  isAskedToLeave: false,
  isLeaving: false,
  hasSteered: false,
  purchase: NO_PURCHASE,
  result: undefined,
};

/** What the client shows after an event. Knows no rule of the game, and nothing of the page. */
// [impl:meteor-rush/fr-018#1]
export function reduce(state: ClientState, event: ClientEvent, now: number): ClientState {
  // Only another version of the client helps.
  if (state.phase === "outdated") return state;
  switch (event.type) {
    case "started":
      return { ...startState, mode: event.payload.mode, hasSteered: state.hasSteered };
    case "state":
      return showView(state, event.view, now);
    case "paused":
      return { ...state, phase: "paused", pausedUntil: now + event.payload.remainingMs };
    case "resumed":
      return { ...state, phase: state.offeredUntil > 0 ? "offer" : "playing" };
    case "continue_offered":
      return offer(state, now + event.payload.remainingMs);
    case "ended":
      return end(state, event.payload);
    case "disconnected":
      return { ...state, phase: "no-page" };
    case "steered":
      return { ...state, hasSteered: true };
    case "leave_asked":
    case "leave_dismissed":
    case "leave_confirmed":
    case "leave_failed":
    case "purchase_asked":
    case "purchase_answered":
      return { ...state, ...answer(event) };
  }
}

/** So many steps can be missing between two views before the client jumps to the later one. */
const SMOOTH_STEPS = 2;

function showView(state: ClientState, sent: unknown, now: number): ClientState {
  const { data: view } = meteorViewSchema.safeParse(sent);
  if (view === undefined) return { ...state, phase: "outdated" };
  const missing = view.step - (state.view?.step ?? Number.NEGATIVE_INFINITY);
  const shown = {
    ...state,
    view,
    viewBefore: missing >= 0 && missing <= SMOOTH_STEPS ? state.view : undefined,
    viewAt: now,
  };
  const waits = state.phase === "loading" || (state.phase === "offer" && view.lives > 0);
  if (!waits) return shown;
  // The first state of a run, or the one after a continue.
  return { ...shown, phase: "playing", offeredUntil: 0, purchase: NO_PURCHASE };
}

function offer(state: ClientState, offeredUntil: number): ClientState {
  const phase = state.phase === "paused" ? "paused" : "offer";
  return { ...state, phase, offeredUntil, isAskedToLeave: false, purchase: NO_PURCHASE };
}

function end(state: ClientState, result: PlayEventPayload<"ended">): ClientState {
  return {
    ...state,
    phase: result.outcome === "failed" ? "failed" : "ended",
    result,
    isAskedToLeave: false,
    isLeaving: false,
    // The arcade may still be asking about a continue. Its answer comes later.
    purchase: state.purchase.status === "asking" ? state.purchase : NO_PURCHASE,
  };
}

type Answer = Extract<ClientEvent, { type: `leave_${string}` | `purchase_${string}` }>;

/** What follows from a question to the player. */
function answer(event: Answer): Partial<ClientState> {
  switch (event.type) {
    case "leave_asked":
      return { isAskedToLeave: true };
    case "leave_dismissed":
      return { isAskedToLeave: false };
    case "leave_confirmed":
      return { isLeaving: true };
    case "leave_failed":
      return { isLeaving: false, isAskedToLeave: false };
    case "purchase_asked":
      return { purchase: { status: "asking", kind: event.kind } };
    case "purchase_answered": {
      const { kind, result } = event;
      // Nothing is bought before the next state or the next run says so.
      if (result.status === "completed") return {};
      return { purchase: { status: "declined", kind, reason: result.reason } };
    }
  }
}

/** After these answers, the arcade would refuse the same request again. */
const FINAL_REASONS: ReadonlySet<DeclineReason> = new Set([
  "cancelled",
  "not_available",
  "sign_in_required",
]);

/** Whether it makes sense to ask the arcade for this. */
export function canAsk({ mode, phase, purchase }: ClientState, kind: PurchaseKind): boolean {
  if (mode === "demo" || phase !== (kind === "continue" ? "offer" : "ended")) return false;
  if (purchase.status !== "declined" || purchase.kind !== kind) return true;
  const isOver = kind === "continue" && purchase.reason === "expired";
  return !isOver && !FINAL_REASONS.has(purchase.reason);
}

import { type View, viewSchema } from "@knit-arcade/dungeon-run-server/messages";
import type { PlayEventPayload, PurchaseResult } from "@knit-arcade/game-sdk";

export type Mode = PlayEventPayload<"started">["mode"];
export type DeclineReason = Extract<PurchaseResult, { status: "declined" }>["reason"];

/** `asking` while the platform asks the player outside of the game. */
export type Purchase = "idle" | "asking" | DeclineReason;

interface End {
  readonly outcome: PlayEventPayload<"ended">["outcome"];
  readonly score: number | null;
}

/** Why nothing can be played. `closed`: the platform ended everything. `outdated`: this client does not understand the state. */
export type Problem = "closed" | "outdated" | "no_answer" | "not_connected";

export interface ClientState {
  /** `offered`: the hero is defeated, and the player decides about a continue. */
  readonly stage: "start" | "loading" | "playing" | "paused" | "offered" | "ended" | "problem";
  readonly mode: Mode;
  /** The last state that arrived in this run. */
  readonly view: View | undefined;
  /** The view whose last turn still has to be told. A run that goes on after a reload has none. */
  readonly news: View | undefined;
  readonly isFewTurns: boolean;
  readonly isLittleTime: boolean;
  /** Why the last command did nothing. It counts up, so that the same reason is told again. */
  readonly refusal: { readonly reason: string; readonly count: number } | undefined;
  /** When the pause or the offer ends, in the time of the clock that came with the event. */
  readonly endsAt: number;
  readonly isLeaving: boolean;
  readonly purchase: Purchase;
  readonly end: End | undefined;
  readonly problem: Problem | undefined;
}

export type ClientEvent =
  | { readonly type: "requested" }
  /** From the end of a run back to the start screen. */
  | { readonly type: "left" }
  | ({ readonly type: "started" } & Pick<PlayEventPayload<"started">, "mode">)
  | { readonly type: "state"; readonly view: unknown }
  | { readonly type: "refused"; readonly reason: string }
  | { readonly type: "paused"; readonly endsAt: number }
  | { readonly type: "resumed" }
  | { readonly type: "offered"; readonly endsAt: number }
  | ({ readonly type: "ended" } & End)
  | { readonly type: "leaving"; readonly isLeaving: boolean }
  | { readonly type: "purchase"; readonly purchase: Purchase }
  | { readonly type: "problem"; readonly problem: Problem };

const FEW_TURNS = 30;
const LITTLE_TIME_SECONDS = 60;

export const START: ClientState = {
  stage: "start",
  mode: "demo",
  view: undefined,
  news: undefined,
  isFewTurns: false,
  isLittleTime: false,
  refusal: undefined,
  endsAt: 0,
  isLeaving: false,
  purchase: "idle",
  end: undefined,
  problem: undefined,
};

/** What the game shows after an event. Knows neither the platform nor the page. */
export function reduce(state: ClientState, event: ClientEvent): ClientState {
  // Nothing follows after the platform closed the game.
  if (state.problem === "closed") return state;
  switch (event.type) {
    case "requested":
      return { ...START, stage: "loading", mode: state.mode };
    case "left":
      return { ...START, mode: state.mode };
    case "started":
      return { ...START, stage: "loading", mode: event.mode };
    case "state":
      return showView(state, event.view);
    case "refused":
      return {
        ...state,
        refusal: { reason: event.reason, count: (state.refusal?.count ?? 0) + 1 },
      };
    case "paused":
      return { ...state, stage: "paused", endsAt: event.endsAt, isLeaving: false };
    case "resumed":
      return { ...state, stage: state.view === undefined ? "loading" : "playing" };
    case "offered":
      return {
        ...state,
        stage: "offered",
        endsAt: event.endsAt,
        isLeaving: false,
        purchase: "idle",
      };
    case "ended":
      return {
        ...state,
        stage: "ended",
        end: { outcome: event.outcome, score: event.score },
        isLeaving: false,
        purchase: "idle",
      };
    case "leaving":
      return { ...state, isLeaving: event.isLeaving };
    case "purchase":
      return { ...state, purchase: event.purchase };
    case "problem":
      return { ...state, stage: "problem", problem: event.problem };
  }
}

/** Whether the next command makes sense. */
export function canPlay({ stage, view, isLeaving }: ClientState): boolean {
  return stage === "playing" && !isLeaving && view?.outcome === null;
}

function showView(state: ClientState, data: unknown): ClientState {
  const parsed = viewSchema.safeParse(data);
  if (!parsed.success) return { ...state, stage: "problem", problem: "outdated" };
  const view = parsed.data;
  return {
    ...state,
    // The state can come before the offer ends or the connection is reported as back.
    stage: view.outcome === null || state.stage === "loading" ? "playing" : state.stage,
    view,
    news: isNewTurn(state.view, view) ? view : state.news,
    isFewTurns: view.turnsLeft <= FEW_TURNS,
    isLittleTime: view.secondsLeft <= LITTLE_TIME_SECONDS,
    refusal: isNewTurn(state.view, view) ? undefined : state.refusal,
    purchase: "idle",
  };
}

/** A new state also comes each second, because of the time. Its last turn is an old one. */
function isNewTurn(before: View | undefined, view: View): boolean {
  if (before === undefined) return false;
  const isContinued = before.outcome === "defeated" && view.outcome === null;
  return isContinued || view.turn !== before.turn;
}

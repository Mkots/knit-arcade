import type { PlayEventPayload } from "@knit-arcade/game-sdk";
import { type MemoryGridView, viewSchema } from "@knit-arcade/memory-grid-server/messages";

type Mode = PlayEventPayload<"started">["mode"];

interface Attempt {
  readonly mode: Mode;
  /** The last state of the server. */
  readonly view: MemoryGridView;
}

/** What the game shows. It only changes with what the platform says. */
export type ClientState =
  | { readonly screen: "connecting" }
  | { readonly screen: "unreachable"; readonly reason: "not_embedded" | "failed" }
  /** Client and server do not understand each other. Nothing follows. */
  | { readonly screen: "outdated" }
  | { readonly screen: "closed" }
  /** `resumed` says that the attempt was running before. */
  | { readonly screen: "loading"; readonly mode: Mode | undefined; readonly resumed: boolean }
  | (Attempt & { readonly screen: "playing" })
  | (Attempt & { readonly screen: "paused" })
  | (Attempt & { readonly screen: "offered"; readonly remainingMs: number })
  | (Attempt & {
      readonly screen: "ended";
      readonly outcome: "completed" | "defeated" | "abandoned";
      readonly score: number;
    })
  | { readonly screen: "lost"; readonly mode: Mode; readonly view: MemoryGridView | undefined };

export type ClientEvent =
  | { readonly type: "connected" }
  | { readonly type: "unreachable"; readonly reason: "not_embedded" | "failed" }
  | { readonly type: "closed" }
  | { readonly type: "started"; readonly payload: PlayEventPayload<"started"> }
  | { readonly type: "state"; readonly payload: PlayEventPayload<"state"> }
  | { readonly type: "paused" }
  | { readonly type: "offered"; readonly payload: PlayEventPayload<"continue_offered"> }
  | { readonly type: "ended"; readonly payload: PlayEventPayload<"ended"> };

export const INITIAL_STATE: ClientState = { screen: "connecting" };

export function viewOf(state: ClientState): MemoryGridView | undefined {
  return "view" in state ? state.view : undefined;
}

/** The state after an event. An event that does not fit changes nothing. */
export function follow(state: ClientState, event: ClientEvent): ClientState {
  if (state.screen === "outdated" || state.screen === "closed") return state;
  switch (event.type) {
    case "connected":
      return { screen: "loading", mode: undefined, resumed: false };
    case "unreachable":
      return { screen: "unreachable", reason: event.reason };
    case "closed":
      return { screen: "closed" };
    case "started":
      return { screen: "loading", mode: event.payload.mode, resumed: event.payload.resumed };
    case "state":
      return followView(state, event.payload.view);
    case "paused":
      return state.screen === "playing" || state.screen === "offered"
        ? { screen: "paused", mode: state.mode, view: state.view }
        : state;
    case "offered":
      return state.screen === "playing"
        ? { ...state, screen: "offered", remainingMs: event.payload.remainingMs }
        : state;
    case "ended":
      return followEnd(state, event.payload);
  }
}

function followView(state: ClientState, content: unknown): ClientState {
  if (!("mode" in state) || state.mode === undefined) return state;
  if (state.screen === "ended" || state.screen === "lost") return state;
  const view = viewSchema.safeParse(content);
  if (!view.success) return { screen: "outdated" };
  return { screen: "playing", mode: state.mode, view: view.data };
}

function followEnd(
  state: ClientState,
  { outcome, score }: PlayEventPayload<"ended">,
): ClientState {
  if (!("mode" in state) || state.mode === undefined) return state;
  if (state.screen === "ended" || state.screen === "lost") return state;
  const { mode } = state;
  const view = viewOf(state);
  if (outcome === "failed" || score === null || view === undefined) {
    return { screen: "lost", mode, view };
  }
  return { screen: "ended", mode, view, outcome, score };
}

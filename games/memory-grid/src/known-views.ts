import type { MemoryGridView } from "@knit-arcade/memory-grid-server/messages";

import { type ClientEvent, type ClientState, follow, INITIAL_STATE } from "./client-state.ts";

// Views for tests, as the server sends them.

/** The state at the start, with these changes. */
export function viewWith(fields: Partial<MemoryGridView> = {}): MemoryGridView {
  return {
    cards: Array.from({ length: 16 }, () => ({ state: "closed" }) as const),
    pairs: 0,
    mismatches: 0,
    allowance: 10,
    remainingSeconds: 180,
    score: 0,
    lastTurn: null,
    ...fields,
  };
}

/** Closed cards, except for these. The keys count from 1. */
export function cardsWith(
  visible: Readonly<Record<number, MemoryGridView["cards"][number]>>,
): MemoryGridView["cards"] {
  return viewWith().cards.map((card, index) => visible[index + 1] ?? card);
}

export const stateEvent = (view: object): ClientEvent => ({
  type: "state",
  payload: { lastSeq: 0, view },
});

export const started = (mode: "demo" | "paid", resumed = false): ClientEvent => ({
  type: "started",
  payload: { mode, resumed, remainingMs: 870_000 },
});

export const ended = (
  outcome: "completed" | "defeated" | "abandoned" | "failed",
  score: number | null,
): ClientEvent => ({ type: "ended", payload: { outcome, score, performance: score } });

export const offered: ClientEvent = {
  type: "offered",
  payload: { remainingMs: 30_000, continuesLeft: 2 },
};

export function after(...events: readonly ClientEvent[]): ClientState {
  return events.reduce(follow, INITIAL_STATE);
}

export const playing = (view = viewWith(), mode: "demo" | "paid" = "demo"): ClientState =>
  after({ type: "connected" }, started(mode), stateEvent(view));

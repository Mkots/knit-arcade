import { type MemoryGridView, PAIRS } from "@knit-arcade/memory-grid-server/messages";

import { type ClientState, viewOf } from "./client-state.ts";
import { create, write } from "./dom.ts";
import type { Texts } from "./texts/index.ts";

const LITTLE_TIME = 10;
const FEW_MISMATCHES = 2;

function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The numbers of the attempt, and what the player can do now. */
// [impl:memory-grid/fr-011#1]
export function createStatus() {
  const entries = (["pairs", "mismatchesLeft", "time", "score"] as const).map((name) => {
    const term = create("dt");
    const value = create("dd");
    return { name, term, value, group: create("div", { class: "number" }, term, value) };
  });
  const list = create("dl", { class: "numbers" }, ...entries.map(({ group }) => group));
  // The announcements say the same, with the position of the card.
  const hint = create("p", { class: "hint", attributes: { "aria-hidden": "true" } });
  const element = create("div", { class: "status" }, list, hint);

  return {
    element,
    show: (state: ClientState, texts: Texts): void => {
      const view = viewOf(state);
      element.hidden = view === undefined;
      if (view === undefined) return;
      const left = view.allowance - view.mismatches;
      const values = {
        pairs: texts.ofAll(view.pairs, PAIRS),
        mismatchesLeft: String(left),
        time: formatTime(view.remainingSeconds),
        score: String(view.score),
      };
      const isScarce = {
        pairs: false,
        mismatchesLeft: left <= FEW_MISMATCHES,
        time: view.remainingSeconds <= LITTLE_TIME,
        score: false,
      };
      for (const { name, term, value, group } of entries) {
        write(term, texts[name]);
        write(value, values[name]);
        group.classList.toggle("scarce", isScarce[name]);
      }
      hint.hidden = state.screen !== "playing" && state.screen !== "paused";
      // Its line stays during an interruption, so that the board does not move.
      write(hint, state.screen === "playing" ? describeStep(view, texts) : "");
    },
  };
}

function describeStep({ lastTurn }: MemoryGridView, texts: Texts): string {
  switch (lastTurn?.kind) {
    case undefined:
      return texts.hintStart;
    case "opened":
      return texts.hintOpened;
    case "pair":
      return texts.hintPair;
    case "mismatch":
      return texts.hintMismatch;
  }
}

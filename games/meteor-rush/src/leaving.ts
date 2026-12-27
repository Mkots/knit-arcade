import type { ClientState } from "./client-state.ts";
import type { PanelContent } from "./panel.ts";
import type { Texts } from "./texts/en.ts";

/** The question before a run is left. The run goes on meanwhile, so the score may still grow. */
// [impl:meteor-rush/fr-020#1]
export function describeLeaving({ view, isLeaving }: ClientState, texts: Texts): PanelContent {
  return {
    name: "leaving",
    title: texts.leaving,
    lines: [texts.leavingText(view?.score ?? 0)],
    buttons: [
      { choice: "play_on", label: texts.playOn, isWaiting: isLeaving },
      { choice: "exit", label: texts.leaveRun, isWaiting: isLeaving },
    ],
    focusesButton: true,
  };
}

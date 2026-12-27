import { HIGHEST_SCORE } from "@knit-arcade/meteor-rush-server/messages";

import { canAsk, type ClientState } from "./client-state.ts";
import { describePurchase } from "./offers.ts";
import type { PanelContent } from "./panel.ts";
import type { Texts } from "./texts/en.ts";

const STEPS_PER_SECOND = 20;

/** The end of a run. Only a paid one can be followed by a purchase, and only a demo by another demo. */
// [impl:meteor-rush/fr-019#1]
export function describeResult(state: ClientState, texts: Texts): PanelContent {
  const { mode, result, view } = state;
  const isWaiting = state.purchase.status === "asking";
  const lines = [
    texts.resultScore(result?.score ?? 0, HIGHEST_SCORE),
    texts.resultPerformance(result?.performance ?? 0),
  ];
  if (view !== undefined) {
    const seconds = Math.floor(view.step / STEPS_PER_SECOND);
    lines.push(texts.resultDetails(seconds, view.collected, view.hits));
  }
  if (mode === "demo") lines.push(texts.demoDoesNotCount);
  return {
    name: "result",
    title: texts[result?.outcome ?? "abandoned"],
    lines,
    message: describePurchase(state, texts),
    buttons: [
      ...(mode === "demo"
        ? [{ choice: "another_demo", label: texts.playAnotherDemo } as const]
        : []),
      ...(canAsk(state, "extra_attempt")
        ? [{ choice: "extra_attempt", label: texts.playAgain, isWaiting } as const]
        : []),
    ],
  };
}

/** The end after a technical failure. What happens to a stake is told by the arcade. */
export function describeFailure({ mode }: ClientState, texts: Texts): PanelContent {
  return {
    name: "failed",
    title: texts.failed,
    lines: [texts.failedText],
    buttons: mode === "demo" ? [{ choice: "another_demo", label: texts.playAnotherDemo }] : [],
  };
}

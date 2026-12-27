import { PAIR_POINTS, PAIRS } from "@knit-arcade/memory-grid-server/messages";

import { titleOfEnd } from "./announcer.ts";
import type { ClientState } from "./client-state.ts";
import { create, createButton, write } from "./dom.ts";
import type { PanelContent, PanelTools } from "./panel.ts";
import { createPurchase } from "./purchases.ts";

type Ended = Extract<ClientState, { screen: "ended" }>;

/** The outcome, the score with its parts, and the way to another attempt. */
// [impl:memory-grid/fr-013#1]
export function createResult(state: Ended, tools: PanelTools): PanelContent {
  const { texts } = tools;
  const { view, score, mode } = state;
  const pairPoints = view.pairs * PAIR_POINTS;
  const isComplete = view.pairs === PAIRS;
  const left = Math.max(0, view.allowance - view.mismatches);
  const part = (name: string, points: number): Node =>
    create(
      "div",
      { class: "part" },
      create("dt", { text: name }),
      create("dd", { text: String(points) }),
    );
  return {
    title: titleOfEnd(state, texts),
    body: [
      create("p", { class: "total", text: texts.resultScore(score) }),
      create(
        "dl",
        { class: "parts" },
        part(texts.pairPoints(view.pairs), pairPoints),
        part(isComplete ? texts.sparedPoints(left) : texts.sparedNothing, score - pairPoints),
      ),
      ...(mode === "demo" ? offerDemo(tools) : offerExtraAttempt(tools)),
    ],
  };
}

/** Another demo is free: the game only says again that it is ready. */
export function offerDemo({ texts, getReady }: PanelTools): Node[] {
  const answer = create("p", { class: "answer", attributes: { role: "alert" } });
  const button = createButton(texts.anotherDemo, () => {
    write(answer, "");
    getReady().catch(() => write(answer, texts.notStarted));
  });
  button.classList.add("main");
  return [answer, create("div", { class: "actions" }, button)];
}

function offerExtraAttempt({ texts, purchases }: PanelTools): Node[] {
  if (purchases === undefined) return [];
  const { answer, button } = createPurchase({
    kind: "extra_attempt",
    purchases,
    label: texts.extraAttempt,
    texts,
  });
  return [answer, create("div", { class: "actions" }, button)];
}

import type { ClientState } from "./client-state.ts";
import { button, element, heading, setText } from "./elements.ts";
import { createJournalPage } from "./journal-page.ts";
import type { Part } from "./model.ts";
import { canAskAgain, describePurchase } from "./offer.ts";
import { createProgress } from "./progress.ts";
import type { Texts } from "./texts/en.ts";

const FLOORS = 5;
const POINTS = { floor: 120, chest: 40, health: 20 } as const;

interface Line {
  readonly name: string;
  readonly sum: string;
  readonly points: number;
}

/** The last screen: how the score came about, and another attempt. */
// The tag of FR-019 belongs here.
export function createResult(actions: { again: () => void; toStart: () => void }): Part {
  const title = heading("h1");
  const reason = element("p");
  const lines = element("tbody");
  const totalName = element("th", { scope: "row", colspan: "2" });
  const total = element("td");
  const table = element(
    "table",
    {},
    lines,
    element("tfoot", {}, element("tr", {}, totalName, total)),
  );
  const demo = element("p", { class: "note" });
  const answer = element("output");
  const again = button(actions.again, { class: "main" });
  const toStart = button(actions.toStart);
  const parts = [createJournalPage(), createProgress()];

  return {
    element: element(
      "section",
      { class: "screen" },
      title,
      reason,
      table,
      demo,
      answer,
      element("div", { class: "row" }, again, toStart),
      ...parts.map((part) => part.element),
    ),
    show: (model) => {
      const { state, language, hasPurchases } = model;
      if (state.end === undefined) return;
      const { texts } = language;
      const { outcome, score } = state.end;
      const isDemo = state.mode === "demo";
      setText(title, texts.end[outcome]);
      setText(reason, describeReason(state, texts));
      table.hidden = score === null;
      lines.replaceChildren(...listLines(state, texts).map(createLine));
      setText(totalName, texts.end.total);
      setText(total, String(score ?? ""));
      setText(demo, isDemo && score !== null ? texts.end.demo : "");
      setText(answer, describePurchase(state.purchase, texts));
      setText(again, texts.end.again);
      setText(toStart, texts.end.toStart);
      again.hidden = !isDemo && (!hasPurchases || !canAskAgain(state.purchase));
      again.setAttribute("aria-disabled", String(state.purchase === "asking"));
      // In a paid frame, only another purchase leads to a run.
      toStart.hidden = !isDemo;
      for (const part of parts) part.show(model);
    },
  };
}

function createLine({ name, sum, points }: Line): HTMLTableRowElement {
  return element(
    "tr",
    {},
    element("th", { scope: "row" }, name),
    element("td", {}, sum),
    element("td", {}, String(points)),
  );
}

/** The parts of the score, or nothing if the last state does not explain it. */
function listLines({ view, end }: ClientState, { end: texts }: Texts): readonly Line[] {
  if (view === undefined || end === undefined || end.score === null) return [];
  const isCompleted = end.outcome === "completed";
  const floors = isCompleted ? FLOORS : view.floor - 1;
  const health = isCompleted ? view.health : 0;
  const lines = [
    { name: texts.floors, sum: texts.sum(floors, POINTS.floor), points: floors * POINTS.floor },
    {
      name: texts.chests,
      sum: texts.sum(view.chests, POINTS.chest),
      points: view.chests * POINTS.chest,
    },
    {
      name: texts.health,
      sum: isCompleted ? texts.sum(health, POINTS.health) : texts.healthOnlyCompleted,
      points: health * POINTS.health,
    },
  ];
  const sum = lines.reduce((all, { points }) => all + points, 0);
  return sum === end.score ? lines : [];
}

function describeReason({ view, end }: ClientState, { end: texts }: Texts): string {
  if (end?.outcome === "failed") return texts.failedText;
  if (end?.outcome !== "defeated" || view === undefined || view.health === 0) return "";
  return view.turnsLeft === 0 ? texts.outOfTurns : texts.outOfTime;
}

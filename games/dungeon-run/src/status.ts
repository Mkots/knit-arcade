import type { View } from "@knit-arcade/dungeon-run-server/messages";

import { element, setText } from "./elements.ts";
import type { Part } from "./model.ts";
import type { Texts } from "./texts/en.ts";

const FLOORS = 5;
const FULL_HEALTH = 10;

const FIELDS = ["floor", "health", "score", "turns", "time"] as const;
type Field = (typeof FIELDS)[number];

/** Floor, health, score, and what is left, as text. The two warnings are read out when they appear. */
// [impl:dungeon-run/fr-014#1]
export function createStatus(): Part {
  const names = new Map(FIELDS.map((field) => [field, element("dt")]));
  const values = new Map(FIELDS.map((field) => [field, element("dd")]));
  const rows = FIELDS.map((field) =>
    element(
      "div",
      { "data-field": field },
      ...[names, values].flatMap((all) => all.get(field) ?? []),
    ),
  );
  const fewTurns = element("output", { class: "warning" });
  const littleTime = element("output", { class: "warning" });
  const list = element("dl", {}, ...rows);

  return {
    element: element(
      "div",
      { class: "status" },
      list,
      element("div", { class: "warnings" }, fewTurns, littleTime),
    ),
    show: ({ state, language: { texts } }) => {
      const { view, isFewTurns, isLittleTime } = state;
      const isRunning = view?.outcome === null;
      for (const field of FIELDS) {
        const value = values.get(field);
        const name = names.get(field);
        if (name !== undefined) setText(name, texts.status[field]);
        if (value !== undefined)
          setText(value, view === undefined ? "–" : describe(view, texts)[field]);
      }
      setText(fewTurns, isRunning && isFewTurns ? texts.status.fewTurns : "");
      setText(littleTime, isRunning && isLittleTime ? texts.status.littleTime : "");
    },
  };
}

function describe(view: View, { status }: Texts): Readonly<Record<Field, string>> {
  const minutes = Math.floor(view.secondsLeft / 60);
  const seconds = String(view.secondsLeft % 60).padStart(2, "0");
  return {
    floor: status.of(view.floor, FLOORS),
    health: status.of(view.health, FULL_HEALTH),
    score: String(view.score),
    turns: String(view.turnsLeft),
    time: `${minutes}:${seconds}`,
  };
}

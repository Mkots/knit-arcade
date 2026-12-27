import type { Problem } from "./client-state.ts";
import { button, element, heading, setText } from "./elements.ts";
import type { Part } from "./model.ts";

export function createLoading(): Part {
  const text = element("output");
  return {
    element: element("section", { class: "loading" }, text),
    show: ({ language: { texts } }) => setText(text, texts.loading),
  };
}

/** Only these can go away without loading the page again. */
const REPEATABLE: ReadonlySet<Problem | undefined> = new Set(["no_answer"]);

/** Nothing can be played, and why. */
export function createProblem(tryAgain: () => void): Part {
  const text = heading("h1");
  const again = button(tryAgain, { class: "main" });
  return {
    element: element("section", { class: "screen" }, text, element("div", { class: "row" }, again)),
    show: ({ state: { problem }, language: { texts } }) => {
      setText(text, problem === undefined ? "" : texts.problems[problem]);
      setText(again, texts.tryAgain);
      again.hidden = !REPEATABLE.has(problem);
    },
  };
}

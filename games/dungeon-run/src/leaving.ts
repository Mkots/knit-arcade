import { button, element, heading, setText } from "./elements.ts";
import type { Part } from "./model.ts";

/** Asks before a run ends for good. */
export function createLeaving(actions: { leave: () => void; stay: () => void }): Part {
  const title = heading("h2");
  const text = element("p");
  const leave = button(actions.leave, { class: "main" });
  const stay = button(actions.stay);
  return {
    element: element(
      "section",
      { class: "panel" },
      title,
      text,
      element("div", { class: "row" }, stay, leave),
    ),
    show: ({ language: { texts } }) => {
      setText(title, texts.leaving.title);
      setText(text, texts.leaving.text);
      setText(leave, texts.leaving.leave);
      setText(stay, texts.leaving.stay);
    },
  };
}

import { describeFloor, describeTurn } from "./description.ts";
import { element, setText } from "./elements.ts";
import type { Model, Part } from "./model.ts";

/** The last turn as a sentence, which is read out once, and the reason why a move did nothing. */
export function createNews(): Part {
  const told = element("output", { class: "told" });
  let last: unknown;

  return {
    element: told,
    show: (model) => {
      const { news, refusal } = model.state;
      const newest = refusal ?? news;
      if (newest === last) return;
      last = newest;
      // A new text node, so that two equal sentences are both read out.
      told.replaceChildren(describeNewest(model));
    },
  };
}

function describeNewest({ state: { news, refusal }, language: { texts } }: Model): string {
  if (refusal === undefined) return news === undefined ? "" : describeTurn(news, texts);
  const { blocked, far, other } = texts.refused;
  return (
    new Map([
      ["blocked", blocked],
      ["far", far],
    ]).get(refusal.reason) ?? other
  );
}

/** The floor in words. It is always there, and opens by itself if there is no picture. */
export function createWords(): Part {
  const title = element("summary");
  const lines = element("ul");
  const noPicture = element("p", { class: "note", hidden: true });
  const details = element("details", {}, title, lines);

  return {
    element: element("div", { class: "words" }, noPicture, details),
    show: ({ state: { view }, language: { texts }, isPictured }) => {
      setText(title, texts.floor.title);
      setText(noPicture, texts.noPicture);
      if (!isPictured && noPicture.hidden) details.open = true;
      noPicture.hidden = isPictured;
      const wanted = view === undefined ? [] : describeFloor(view, texts);
      while (lines.children.length > wanted.length) lines.lastElementChild?.remove();
      for (const [index, text] of wanted.entries()) {
        const line = lines.children[index] ?? lines.appendChild(element("li"));
        setText(line, text);
      }
    },
  };
}

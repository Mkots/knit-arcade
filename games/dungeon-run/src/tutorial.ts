import { button, element, heading, setText, toAddress } from "./elements.ts";
import type { Model, Part } from "./model.ts";
import { drawBeetle, drawChest, drawHero, drawMoth, drawStairs } from "./pictures.ts";
import type { Texts } from "./texts/en.ts";

export interface Tutorial extends Part {
  readonly open: () => void;
  readonly isOpen: () => boolean;
}

/** Explains the game in four steps. Closing it in any way counts as closed. */
export function createTutorial(onClosed: () => void): Tutorial {
  const title = heading("h2");
  const count = element("p", { class: "count" });
  const scenery = element("div", { class: "scenery" });
  const name = element("h3");
  const text = element("p");
  const next = button(() => goTo(step + 1), { class: "main" });
  const skip = button(() => dialog.close());
  const dialog = element(
    "dialog",
    { class: "tutorial" },
    title,
    count,
    scenery,
    element("div", { "aria-live": "polite" }, name, text),
    element("div", { class: "row" }, next, skip),
  );
  dialog.addEventListener("close", onClosed);
  let step = 0;
  let texts: Texts | undefined;

  function goTo(wanted: number): void {
    if (texts === undefined) return;
    const content = texts.tutorial.steps[wanted];
    if (content === undefined) return dialog.close();
    step = wanted;
    const { steps } = texts.tutorial;
    setText(title, texts.tutorial.title);
    setText(count, texts.tutorial.step(step + 1, steps.length));
    setText(name, content.title);
    setText(text, content.text);
    const isLast = step === steps.length - 1;
    setText(next, isLast ? texts.tutorial.done : texts.tutorial.next);
    setText(skip, texts.tutorial.skip);
    skip.hidden = isLast;
    scenery.replaceChildren(
      ...(PICTURES[step] ?? []).map((svg) => element("img", { alt: "", src: toAddress(svg) })),
    );
  }

  return {
    element: dialog,
    isOpen: () => dialog.open,
    open: () => {
      if (dialog.open) return;
      goTo(0);
      dialog.showModal();
      // The page would have to allow it otherwise.
      if (document.hasFocus()) title.focus();
    },
    show: ({ language }: Model) => {
      if (texts === language.texts) return;
      texts = language.texts;
      goTo(step);
    },
  };
}

const PICTURES: readonly (readonly string[])[] = [
  [drawHero("berry")],
  [drawMoth("attacking"), drawHero("berry", "attacking"), drawBeetle("attacking")],
  [drawChest(false), drawChest(true)],
  [drawStairs()],
];

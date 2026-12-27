import { setText } from "./panel.ts";
import type { Texts } from "./texts/en.ts";

interface Guide {
  readonly element: HTMLElement;
  readonly show: (isVisible: boolean, texts: Texts) => void;
}

/** Explains the controls above the field. The first meteor needs 4 seconds, so nobody has to confirm it. */
export function createGuide(): Guide {
  const element = document.createElement("section");
  const title = document.createElement("h2");
  const lines = Array.from({ length: 4 }, () => document.createElement("p"));
  element.id = "guide";
  element.className = "guide";
  element.append(title, ...lines);
  return {
    element,
    show: (isVisible, texts) => {
      // It still describes the field for assistive technology when it is hidden.
      element.hidden = !isVisible;
      const { controlsPointer, controlsGoal, controlsSight } = texts;
      setText(title, texts.controls);
      for (const [index, text] of [
        // Without the focus, no key arrives here.
        document.hasFocus() ? texts.controlsKeys : texts.controlsKeysFirst,
        controlsPointer,
        controlsGoal,
        controlsSight,
      ].entries()) {
        const line = lines[index];
        if (line !== undefined) setText(line, text);
      }
    },
  };
}

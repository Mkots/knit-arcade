import { element } from "./elements.ts";
import type { Model, Part } from "./model.ts";

/** Shows one part at a time, or none. The heading of a new one gets the focus, as long as the visitor is in the game. */
export function createSwitch<Name extends string>(
  parts: Readonly<Record<Name, Part>>,
  choose: (model: Model) => Name | undefined,
  /** Gets the focus when the last part is gone. */
  fallback?: HTMLElement,
): Part {
  const all = new Map<string | undefined, Part>(Object.entries<Part>(parts));
  let shown: string | undefined;

  return {
    element: element("div", { class: "switch" }, ...[...all.values()].map((part) => part.element)),
    show: (model) => {
      const wanted = choose(model);
      for (const [name, part] of all) {
        part.element.hidden = name !== wanted;
        part.show(model);
      }
      if (wanted === shown) return;
      shown = wanted;
      const target = all.get(wanted)?.element.querySelector<HTMLElement>("[tabindex='-1']");
      if (document.hasFocus()) (target ?? fallback)?.focus();
    },
  };
}

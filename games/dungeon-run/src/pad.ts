import type { Command, Direction } from "@knit-arcade/dungeon-run-server/messages";

import { canPlay } from "./client-state.ts";
import { button, element } from "./elements.ts";
import type { Part } from "./model.ts";

const SIGNS = { left: "←", up: "↑", wait: "●", down: "↓", right: "→" } as const;
type Name = keyof typeof SIGNS;
const NAMES: readonly Name[] = ["left", "up", "wait", "down", "right"];

/** The five buttons for everything that a hero can do. */
export function createPad(choose: (command: Command) => void): Part {
  const pad = element("div", { class: "pad", role: "group" });
  const buttons = NAMES.map((name) => {
    const created = button(() => choose(toCommand(name)), { "data-name": name });
    created.append(element("span", { "aria-hidden": "true" }, SIGNS[name]));
    pad.append(created);
    return { name, created };
  });

  return {
    element: pad,
    show: ({ state, language: { texts } }) => {
      pad.setAttribute("aria-label", texts.controls.label);
      for (const { name, created } of buttons) {
        created.setAttribute("aria-label", texts.controls[name]);
        // Not `disabled`, because the button would lose the focus.
        created.setAttribute("aria-disabled", String(!canPlay(state)));
      }
    },
  };
}

function toCommand(name: Direction | "wait"): Command {
  return name === "wait" ? { kind: "wait" } : { kind: "move", direction: name };
}

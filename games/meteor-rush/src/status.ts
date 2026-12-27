import type { MeteorView } from "@knit-arcade/meteor-rush-server/messages";

import { setText } from "./panel.ts";
import type { Texts } from "./texts/en.ts";

const LIVES = 3;
const STEPS_PER_SECOND = 20;
const SVG = "http://www.w3.org/2000/svg";

interface Status {
  readonly element: HTMLElement;
  readonly show: (view: MeteorView | undefined, isPlaying: boolean, texts: Texts) => void;
}

/** Lives, remaining seconds, score, and the way out. */
// [impl:meteor-rush/fr-013#1]
export function createStatus(askToLeave: () => void): Status {
  const element = document.createElement("header");
  const list = document.createElement("dl");
  const lives = addEntry(list);
  const time = addEntry(list);
  const score = addEntry(list);
  const livesText = document.createElement("span");
  livesText.className = "hidden-text";
  const ships = Array.from({ length: LIVES }, createShipIcon);
  lives.value.append(livesText, ...ships);

  const leave = document.createElement("button");
  leave.type = "button";
  leave.addEventListener("click", askToLeave);
  element.className = "status";
  element.append(list, leave);

  return {
    element,
    show: (view, isPlaying, texts) => {
      setText(lives.name, texts.lives);
      setText(time.name, texts.time);
      setText(score.name, texts.score);
      setText(leave, texts.leave);
      leave.classList.toggle("absent", !isPlaying);
      list.hidden = view === undefined;
      if (view === undefined) return;
      setText(livesText, String(view.lives));
      for (const [index, ship] of ships.entries()) {
        ship.classList.toggle("lost", index >= view.lives);
      }
      setText(time.value, texts.seconds(Math.ceil((view.steps - view.step) / STEPS_PER_SECOND)));
      setText(score.value, String(view.score));
    },
  };
}

function addEntry(list: HTMLElement): { name: HTMLElement; value: HTMLElement } {
  const entry = document.createElement("div");
  const name = document.createElement("dt");
  const value = document.createElement("dd");
  entry.append(name, value);
  list.append(entry);
  return { name, value };
}

/** The dart of the field, as a small picture. */
function createShipIcon(): SVGElement {
  const icon = document.createElementNS(SVG, "svg");
  const shape = document.createElementNS(SVG, "path");
  icon.setAttribute("viewBox", "-16 -20 32 36");
  icon.setAttribute("aria-hidden", "true");
  shape.setAttribute("d", "M0-18 14 13 0 6-14 13z");
  icon.append(shape);
  return icon;
}

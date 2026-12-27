import type { CardView } from "@knit-arcade/memory-grid-server/messages";

import { type ClientState, viewOf } from "./client-state.ts";
import { create } from "./dom.ts";
import { shareFocus } from "./focus.ts";
import { drawBack, drawMotif, nameMotif } from "./motifs.ts";
import type { Texts } from "./texts/index.ts";

const ROWS = 4;
const COLUMNS = 4;

/** Where a card lies, both numbers from 1. */
export function describePosition(card: number, texts: Texts): string {
  return texts.position(Math.ceil(card / COLUMNS), ((card - 1) % COLUMNS) + 1);
}

export interface Board {
  readonly element: HTMLElement;
  /** Shows what the server said last. */
  show(state: ClientState, texts: Texts): void;
  /** Takes the pressed look away from cards whose selection was answered. */
  release(): void;
  focus(): void;
}

/** Sixteen buttons, which stay the same from the first state to the last one, so that the focus stays as well. */
// [impl:memory-grid/fr-010#1]
export function createBoard(select: (card: number) => void): Board {
  const cards = Array.from({ length: ROWS * COLUMNS }, (_, index) => createCard(index + 1, select));
  const buttons = cards.map(({ button }) => button);
  const rows = Array.from({ length: ROWS }, (_, row) =>
    create(
      "div",
      { class: "row", attributes: { role: "row" } },
      ...buttons
        .slice(row * COLUMNS, (row + 1) * COLUMNS)
        .map((button) => create("div", { attributes: { role: "gridcell" } }, button)),
    ),
  );
  const element = create("div", { class: "board", attributes: { role: "grid" } }, ...rows);
  shareFocus(element, buttons);

  return {
    element,
    show: (state, texts) => {
      const view = viewOf(state);
      element.hidden = view === undefined;
      if (view === undefined) return;
      element.setAttribute("aria-label", texts.board);
      for (const [index, card] of cards.entries()) {
        card.show(view.cards[index] ?? { state: "closed" }, state.screen === "playing", texts);
      }
    },
    release: () => {
      for (const button of buttons) button.classList.remove("pressed");
    },
    focus: () => buttons.find(({ tabIndex }) => tabIndex === 0)?.focus(),
  };
}

function createCard(number: number, select: (card: number) => void) {
  const button = create("button", { class: "card", attributes: { type: "button" } });
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-disabled") === "true") return;
    button.classList.add("pressed");
    select(number);
  });
  let shown: string | undefined;

  function show(card: CardView, isSelectable: boolean, texts: Texts): void {
    const motif = card.state === "closed" ? undefined : card.motif;
    const state = { closed: texts.faceDown, open: texts.open, found: texts.found }[card.state];
    const name = motif === undefined ? state : `${nameMotif(motif, texts)}, ${state}`;
    button.setAttribute("aria-label", `${describePosition(number, texts)}: ${name}`);
    button.setAttribute("aria-disabled", String(!isSelectable || card.state !== "closed"));
    button.dataset["state"] = card.state;
    const next = String(motif);
    if (next === shown) return;
    const side = create(
      "span",
      { class: motif === undefined ? "side back" : "side face" },
      motif === undefined ? drawBack() : drawMotif(motif),
    );
    // The first cards lie there already. Only later ones turn over.
    if (shown !== undefined) side.classList.add("turning");
    shown = next;
    button.replaceChildren(side);
  }
  return { button, show };
}

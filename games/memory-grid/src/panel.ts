import type { Play, Purchases } from "@knit-arcade/game-sdk";

import type { ClientState } from "./client-state.ts";
import { create } from "./dom.ts";
import type { Texts } from "./texts/index.ts";

/** What the content of a panel can use. */
export interface PanelTools {
  readonly texts: Texts;
  readonly play: Play;
  readonly purchases: Purchases | undefined;
  /** Says that the game is ready for an attempt. */
  readonly getReady: () => Promise<void>;
}

export interface PanelContent {
  readonly title: string;
  readonly body: readonly Node[];
  /** Called when something else is shown. */
  readonly remove?: () => void;
}

/** The place for the offer and the result. It gets the focus, because the board cannot be used any more. */
export function createPanel(describe: (state: ClientState) => PanelContent | undefined) {
  const element = create("section", { class: "panel" });
  let content: PanelContent | undefined;
  let shownFor: { readonly state: ClientState; readonly texts: Texts } | undefined;
  element.hidden = true;

  return {
    element,
    show: (state: ClientState, texts: Texts): void => {
      if (state === shownFor?.state && texts === shownFor.texts) return;
      shownFor = { state, texts };
      content?.remove?.();
      content = describe(state);
      element.hidden = content === undefined;
      if (content === undefined) return element.replaceChildren();
      const heading = create("h2", { text: content.title, attributes: { tabindex: "-1" } });
      element.replaceChildren(heading, ...content.body);
      // The visitor may be somewhere else on the page of the platform.
      if (document.hasFocus()) heading.focus({ preventScroll: true });
      element.scrollIntoView({ block: "nearest" });
    },
  };
}

import type { ClientState } from "./client-state.ts";
import { describePanel } from "./screen.ts";
import type { Texts } from "./texts/en.ts";

export interface Announcer {
  readonly element: HTMLElement;
  readonly announce: (text: string) => void;
}

/** The one place whose changes assistive technology reads out. */
export function createAnnouncer(): Announcer {
  const element = document.createElement("output");
  element.className = "hidden-text";
  return {
    element,
    announce: (text) => {
      element.textContent = text;
    },
  };
}

/** What a player who does not watch the field has to hear about a change, if there is something. */
// [impl:meteor-rush/fr-017#1]
export function describeNews(
  before: ClientState,
  after: ClientState,
  texts: Texts,
  now: number,
): string | undefined {
  if (before.phase !== after.phase) return describePhase(before, after, texts, now);
  // Whoever loaded the game again only learns what is new.
  const isHit = (after.view?.hits ?? 0) > (before.view?.hits ?? Number.POSITIVE_INFINITY);
  const lives = after.view?.lives ?? 0;
  return isHit && lives > 0 ? texts.announceLives(lives) : undefined;
}

function describePhase(
  before: ClientState,
  after: ClientState,
  texts: Texts,
  now: number,
): string | undefined {
  if (after.phase === "playing") {
    const isStart = before.phase === "loading" && after.view?.hits === 0;
    return isStart ? texts.announceStart : texts.announceResumed;
  }
  const panel = describePanel({ ...after, isAskedToLeave: false }, texts, now);
  return panel && [panel.title, ...panel.lines].map(endSentence).join(" ");
}

function endSentence(text: string): string {
  return /[.!?…]$/.test(text) ? text : `${text}.`;
}

import type { ClientState } from "./client-state.ts";
import { describeLeaving } from "./leaving.ts";
import { describeOffer } from "./offers.ts";
import type { PanelContent } from "./panel.ts";
import { describeFailure, describeResult } from "./result.ts";
import type { Texts } from "./texts/en.ts";

const notice = (name: string, title: string, ...lines: string[]): PanelContent => ({
  name,
  title,
  lines,
  buttons: [],
});

/** The panel above the field that fits the state, if there is one. */
export function describePanel(
  state: ClientState,
  texts: Texts,
  now: number,
): PanelContent | undefined {
  const { phase } = state;
  if (phase === "loading") return notice("loading", texts.loading);
  if (phase === "no-page") return notice("no-page", texts.noPage, texts.noPageText);
  if (phase === "outdated") return notice("outdated", texts.outdated, texts.outdatedText);
  if (phase === "failed") return describeFailure(state, texts);
  if (phase === "ended") return describeResult(state, texts);
  if (state.isAskedToLeave) return describeLeaving(state, texts);
  if (phase === "offer") return describeOffer(state, texts, now);
  if (phase !== "paused") return undefined;
  const seconds = Math.max(0, Math.ceil((state.pausedUntil - now) / 1000));
  return notice("paused", texts.paused, texts.pausedText, texts.pausedLeft(seconds));
}

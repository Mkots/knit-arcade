import type { GamePreferences } from "@knit-arcade/game-sdk";

import { findLanguage, type Language } from "./texts/index.ts";

/** What counts until the platform says something, or if it never does. */
export const DEFAULT_PREFERENCES: GamePreferences = {
  locale: "en",
  theme: "dark",
  sound: false,
  reducedMotion: false,
};

/** Puts theme, motion and language on the page. The scene and the sounds get theirs from the caller. */
// The tag of FR-020 belongs here.
export function applyPreferences(
  root: HTMLElement,
  { locale, theme, reducedMotion }: GamePreferences,
): Language {
  const language = findLanguage(locale);
  root.dataset["theme"] = theme;
  root.dataset["motion"] = reducedMotion ? "reduced" : "full";
  // The language of the texts and not the wanted one, so that they are pronounced correctly.
  root.lang = language.code;
  return language;
}

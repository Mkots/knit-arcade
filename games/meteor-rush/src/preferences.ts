import type { GamePreferences } from "@knit-arcade/game-sdk";

import type { Texts } from "./texts/en.ts";
import { findTexts } from "./texts/index.ts";
import type { Theme } from "./textures.ts";

export interface Settings {
  readonly texts: Texts;
  readonly theme: Theme;
  readonly hasSound: boolean;
  readonly isMotionReduced: boolean;
}

/** What holds until the arcade says something else. */
export const DEFAULTS: GamePreferences = {
  locale: "en",
  theme: "dark",
  sound: false,
  reducedMotion: false,
};

/** Gives the page the language, the theme and the motion that the visitor chose, and returns what the other parts need. */
// [impl:meteor-rush/fr-015#1]
export function applyPreferences(
  { locale, theme, sound, reducedMotion }: GamePreferences,
  root: HTMLElement = document.documentElement,
): Settings {
  const { language, texts } = findTexts(locale);
  const isMotionReduced =
    reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.lang = language;
  root.dataset["theme"] = theme;
  root.dataset["motion"] = isMotionReduced ? "reduced" : "full";
  document.title = texts.title;
  return { texts, theme, hasSound: sound, isMotionReduced };
}

import type { GamePreferences, Preferences } from "@knit-arcade/game-sdk";

import { findTexts, type Texts } from "./texts/index.ts";

interface Applied {
  readonly texts: Texts;
  readonly sound: boolean;
}

/** Until the platform has said something, the device decides, and nothing is heard. */
export const DEFAULTS: Applied = { ...findTexts("en"), sound: false };

/** Follows the preferences of the platform. The style sheet does the rest for theme and motion. */
// [impl:memory-grid/fr-015#1]
export function followPreferences(
  preferences: Preferences | undefined,
  onChange: (applied: Applied) => void,
): void {
  const root = document.documentElement;
  preferences?.onChanged(({ locale, theme, sound, reducedMotion }: GamePreferences) => {
    const { language, texts } = findTexts(locale);
    root.lang = language;
    root.dataset["theme"] = theme;
    root.dataset["motion"] = reducedMotion ? "reduced" : "full";
    onChange({ texts, sound });
  });
}

import { en, type Texts } from "./en.ts";

/** Every language of the game. A text that a language does not have is in English. */
const catalog: Readonly<Record<string, Partial<Texts>>> = { en };

/** The texts for a tag such as `de` or `en-GB`, and the language that they are in. */
export function findTexts(locale: string): { readonly language: string; readonly texts: Texts } {
  const [language = ""] = locale.toLowerCase().split("-");
  const translated = Object.hasOwn(catalog, language) ? catalog[language] : undefined;
  return translated === undefined
    ? { language: "en", texts: en }
    : { language, texts: { ...en, ...translated } };
}

export type { Texts } from "./en.ts";

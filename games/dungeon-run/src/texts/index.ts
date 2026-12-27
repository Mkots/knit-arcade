import { en, type Texts } from "./en.ts";

/** A part of another language may be missing. */
export type Translation = Partial<Texts>;

const CATALOGS: ReadonlyMap<string, Translation> = new Map([["en", en]]);

export interface Language {
  /** The language of the texts, which is not always the wanted one. */
  readonly code: string;
  readonly texts: Texts;
}

/** The texts for a locale such as `en-GB`. English stands in for a language and for each part that is missing. */
export function findLanguage(locale: string, catalogs = CATALOGS): Language {
  const code = locale.split("-")[0]?.toLowerCase() ?? "";
  const translation = catalogs.get(code);
  if (translation === undefined) return { code: "en", texts: en };
  return { code, texts: { ...en, ...translation } };
}

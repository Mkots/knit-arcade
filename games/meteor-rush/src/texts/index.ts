import { en, type Texts } from "./en.ts";

/** What each language translates. A text that is missing here is shown in English. */
type Catalogs = Readonly<Record<string, Partial<Texts>>>;

const catalogs: Catalogs = { en };

export interface Localized {
  /** The language of the texts, as a BCP 47 tag. */
  readonly language: string;
  readonly texts: Texts;
}

/** The texts for a tag such as `de-AT`: those of the exact tag, of its language, or English. */
export function findTexts(locale: string, available: Catalogs = catalogs): Localized {
  const language = [locale, locale.split("-")[0] ?? ""].find((tag) =>
    Object.hasOwn(available, tag),
  );
  if (language === undefined) return { language: "en", texts: en };
  return { language, texts: { ...en, ...available[language] } };
}

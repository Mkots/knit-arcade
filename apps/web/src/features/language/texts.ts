import { useRouter } from "@tanstack/react-router";

import { type Language, TEST_LANGUAGE } from "./languages.ts";
import { markTexts } from "./test-language.ts";

/** A text with values is a function, so that a missing value does not compile. */
type Texts = Readonly<Record<string, string | ((...values: never[]) => string)>>;

/** The texts of one area. English is complete, and the type of all others, whose texts may be missing. */
type Catalog<T> = { readonly en: T } & {
  readonly [L in Exclude<Language, "en" | typeof TEST_LANGUAGE>]?: Partial<T>;
};

// [impl:app-shell/fr-019#1]
export function textsIn<T extends Texts>(catalog: Catalog<T>, language: Language): T {
  const translation = language === TEST_LANGUAGE ? markTexts(catalog.en) : catalog[language];
  return { ...catalog.en, ...translation };
}

/** The language of the page. Its address decides, so it does not change while the page is open. */
export function useLanguage(): Language {
  return useRouter().options.context.language;
}

export function useTexts<T extends Texts>(catalog: Catalog<T>): T {
  return textsIn(catalog, useLanguage());
}

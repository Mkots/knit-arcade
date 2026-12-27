/** Marks each text of the interface, and is only offered for tests. */
export const TEST_LANGUAGE = "en-XA";
const DEFAULT_LANGUAGE = "en";

/** A new language needs a name here, its name below, and translations in the catalogs. */
const PUBLIC_LANGUAGES = [DEFAULT_LANGUAGE] as const;

export type Language = (typeof PUBLIC_LANGUAGES)[number] | typeof TEST_LANGUAGE;

/** Each language in its own words. */
export const LANGUAGE_NAMES: Readonly<Record<Language, string>> = {
  en: "English",
  [TEST_LANGUAGE]: "Marked English",
};

export function offeredLanguages(testPages: boolean): readonly Language[] {
  return testPages ? [...PUBLIC_LANGUAGES, TEST_LANGUAGE] : PUBLIC_LANGUAGES;
}

/**
 * The language that an address names, and the path without it. A language that is not offered stays a part of the path, where no
 * page matches it.
 */
export function splitAddress(
  pathname: string,
  offered: readonly Language[],
): { readonly language: Language; readonly path: string } {
  const [, first] = pathname.split("/", 2);
  const language = offered.find((name) => name !== DEFAULT_LANGUAGE && name === first);
  if (language === undefined) return { language: DEFAULT_LANGUAGE, path: pathname };
  return { language, path: pathname.slice(language.length + 1) || "/" };
}

/** The address of a page in a language. English has no name in it. */
export function addressIn(language: Language, path: string): string {
  if (language === DEFAULT_LANGUAGE) return path;
  return path === "/" ? `/${language}` : `/${language}${path}`;
}

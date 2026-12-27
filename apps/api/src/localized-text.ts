export const FALLBACK_LOCALE = "en";

/** A text in the language of a request, or in English without a translation. The language may be anything. */
export function chooseText(text: Readonly<Record<string, string>>, locale: string): string {
  return (Object.hasOwn(text, locale) ? text[locale] : text[FALLBACK_LOCALE]) ?? "";
}

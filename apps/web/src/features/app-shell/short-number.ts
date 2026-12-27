import type { Language } from "../language/languages.ts";

const SHORTENED_FROM = 100_000;

/** A large number for a small screen, or nothing if it fits. It is rounded down, so that nobody seems to have more than there is. */
export function shortenNumber(value: number, language: Language): string | undefined {
  if (value < SHORTENED_FROM) return undefined;
  return new Intl.NumberFormat(language, {
    notation: "compact",
    maximumFractionDigits: 1,
    roundingMode: "floor",
  }).format(value);
}

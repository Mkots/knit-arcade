import type { Language } from "./languages.ts";

const MINUTE_SECONDS = 60;
const HOUR_MINUTES = 60;

interface PluralForms {
  readonly one: string;
  readonly other: string;
}

const formatsByLanguage = new Map<Language, Formats>();

interface Formats {
  readonly number: (value: number) => string;
  /** Puts the number before the form that fits it. */
  readonly plural: (count: number, forms: PluralForms) => string;
  /** Hours and minutes. A minute that has begun counts. */
  readonly duration: (seconds: number) => string;
  /** Day and time in a time zone, or in the one of the device. */
  readonly instant: (value: Date, timeZone?: string) => string;
  /** A day in UTC such as `2027-01-04`, with its year. */
  readonly date: (id: string) => string;
  /** The month of a season such as `2027-01`. */
  readonly season: (id: string) => string;
  /** A day such as `2027-01-05`, without its year. */
  readonly day: (id: string) => string;
}

/** Numbers and times in the format of a language. Creating them is slow, so each language does it once. */
// [impl:app-shell/fr-018#1]
export function formatsFor(language: Language): Formats {
  const known = formatsByLanguage.get(language);
  if (known !== undefined) return known;
  const created = createFormats(language);
  formatsByLanguage.set(language, created);
  return created;
}

function createFormats(language: Language): Formats {
  const integers = new Intl.NumberFormat(language);
  const plurals = new Intl.PluralRules(language);
  const inUnit = (value: number, unit: string): string =>
    new Intl.NumberFormat(language, { style: "unit", unit }).format(value);
  return {
    number: (value) => integers.format(value),
    plural: (count, forms) =>
      `${integers.format(count)} ${plurals.select(count) === "one" ? forms.one : forms.other}`,
    duration: (seconds) => {
      const minutes = Math.ceil(Math.max(0, seconds) / MINUTE_SECONDS);
      const [hours, rest] = [Math.floor(minutes / HOUR_MINUTES), minutes % HOUR_MINUTES];
      const parts = [
        ...(hours > 0 ? [inUnit(hours, "hour")] : []),
        ...(rest > 0 || hours === 0 ? [inUnit(rest, "minute")] : []),
      ];
      return parts.join(" ");
    },
    instant: (value, timeZone) =>
      new Intl.DateTimeFormat(language, {
        dateStyle: "medium",
        timeStyle: "short",
        ...(timeZone === undefined ? {} : { timeZone }),
      }).format(value),
    date: (id) =>
      new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "UTC" }).format(
        new Date(`${id}T00:00:00Z`),
      ),
    season: (id) =>
      new Intl.DateTimeFormat(language, { month: "long", year: "numeric", timeZone: "UTC" }).format(
        new Date(`${id}-01T00:00:00Z`),
      ),
    day: (id) =>
      new Intl.DateTimeFormat(language, { month: "long", day: "numeric", timeZone: "UTC" }).format(
        new Date(`${id}T00:00:00Z`),
      ),
  };
}

import { useCallback, useSyncExternalStore } from "react";
import { z } from "zod";

import { type Language, LANGUAGE_NAMES } from "../language/languages.ts";
import { useLanguage } from "../language/texts.ts";

export const COOKIE = "knit_preferences";
const VERSION = 1;
const LIFETIME_SECONDS = 365 * 24 * 60 * 60;

const themeSchema = z.enum(["system", "light", "dark"]);
const motionSchema = z.enum(["system", "reduced"]);
const languageSchema = z.string().transform((value, context): Language => {
  const known = Object.keys(LANGUAGE_NAMES).find((name): name is Language => name === value);
  if (known !== undefined) return known;
  context.addIssue("Not a language of the arcade");
  return z.NEVER;
});

/** Each field is checked alone, so that a broken one does not affect the others. */
const storedSchema = z
  .object({
    v: z.literal(VERSION),
    theme: themeSchema.catch("system"),
    sound: z.boolean().catch(true),
    motion: motionSchema.catch("system"),
    language: languageSchema.optional().catch(undefined),
    sidebar: z.enum(["open", "collapsed"]).catch("open"),
  })
  .transform(({ theme, sound, motion, language, sidebar }) => ({
    theme,
    sound,
    motion,
    language,
    sidebar,
  }));

/** The choices of this browser. They say nothing about an account. */
type Preferences = Readonly<z.output<typeof storedSchema>>;

const DEFAULTS: Preferences = storedSchema.parse({ v: VERSION });

/** Reads the preferences from all cookies of a page. */
// [impl:app-shell/fr-020#1]
export function readPreferences(cookies: string): Preferences {
  const entry = cookies.split("; ").find((cookie) => cookie.startsWith(`${COOKIE}=`));
  if (entry === undefined) return DEFAULTS;
  try {
    const content = decodeURIComponent(entry.slice(COOKIE.length + 1));
    return storedSchema.safeParse(JSON.parse(content)).data ?? DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

/** The cookie that keeps the preferences for a year. */
export function writePreferences(preferences: Preferences, isSecure: boolean): string {
  const content = encodeURIComponent(JSON.stringify({ v: VERSION, ...preferences }));
  const cookie = `${COOKIE}=${content}; Path=/; SameSite=Lax; Max-Age=${LIFETIME_SECONDS}`;
  return isSecure ? `${cookie}; Secure` : cookie;
}

/** The preferences of the open page. They also count when the browser refuses to store them. */
let current: Preferences | undefined;
const listeners = new Set<() => void>();

function readCurrent(): Preferences {
  current ??= readPreferences(document.cookie);
  return current;
}

function store(preferences: Preferences): void {
  document.cookie = writePreferences(preferences, location.protocol === "https:");
}

/** Counts the lifetime from this visit. Without a choice, there is nothing to keep. */
export function renewPreferences(): void {
  if (document.cookie.includes(`${COOKIE}=`)) store(readCurrent());
}

export function changePreferences(change: Partial<Preferences>): void {
  current = { ...readCurrent(), ...change };
  showOn(document.documentElement, current);
  for (const listener of listeners) listener();
  store(current);
}

/** The attributes that the theme reads. The script for the first frame sets the same ones. */
function showOn(root: HTMLElement, { theme, motion, sidebar }: Preferences): void {
  const attributes = {
    theme: theme === "system" ? undefined : theme,
    motion: motion === "system" ? undefined : motion,
    sidebar: sidebar === "open" ? undefined : sidebar,
  };
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined) delete root.dataset[name];
    else root.dataset[name] = value;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The choices of the visitor. The server and the first pass in the browser only know the defaults. */
export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, readCurrent, () => DEFAULTS);
}

/** What a game gets, after the device had its say. Calculated in the browser, and never stored. */
interface EffectivePreferences {
  readonly locale: Language;
  readonly theme: "light" | "dark";
  readonly sound: boolean;
  readonly reducedMotion: boolean;
}

export function useEffectivePreferences(): EffectivePreferences {
  const { theme, sound, motion } = usePreferences();
  const locale = useLanguage();
  const deviceTheme = useDevice("(prefers-color-scheme: dark)") ? "dark" : "light";
  const deviceReducesMotion = useDevice("(prefers-reduced-motion: reduce)");
  return {
    locale,
    theme: theme === "system" ? deviceTheme : theme,
    sound,
    reducedMotion: deviceReducesMotion || motion === "reduced",
  };
}

function useDevice(query: string): boolean {
  const follow = useCallback(
    (listener: () => void) => {
      const device = matchMedia(query);
      device.addEventListener("change", listener);
      return () => device.removeEventListener("change", listener);
    },
    [query],
  );
  return useSyncExternalStore(
    follow,
    () => matchMedia(query).matches,
    () => false,
  );
}

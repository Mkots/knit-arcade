import { describe, expect, it } from "vitest";

import { readPreferences, writePreferences } from "./preferences.ts";

const defaults = { theme: "system", sound: true, motion: "system", sidebar: "open" } as const;
const chosen = {
  theme: "dark",
  sound: false,
  motion: "reduced",
  language: "en-XA",
  sidebar: "collapsed",
} as const;

const store = (content: unknown): string =>
  `other=1; knit_preferences=${encodeURIComponent(JSON.stringify(content))}; another=2`;

/** Nothing for the language, which has no default. */
const defaultOf = (field: string): object =>
  Object.fromEntries(Object.entries(defaults).filter(([name]) => name === field));

// [test:app-shell/fr-020-invalid#1]
describe("Invalid preferences count as their defaults", () => {
  it("The stored preferences have the theme purple and sound off", () => {
    expect(readPreferences(store({ v: 1, theme: "purple", sound: false }))).toEqual({
      ...defaults,
      sound: false,
    });
  });

  it.each([
    ["theme", "purple"],
    ["sound", "loud"],
    ["motion", "wild"],
    ["language", "xx"],
    ["language", "toString"],
    ["sidebar", 7],
  ])("The %s is %s, and all others stay", (field, value) => {
    const { [field]: _, ...others } = Object.fromEntries(Object.entries(chosen));
    const read = readPreferences(store({ v: 1, ...chosen, [field]: value }));
    expect(read).toEqual({ ...others, ...defaultOf(field) });
  });

  it.each([
    ["is missing", "other=1"],
    ["is empty", "knit_preferences="],
    ["is no JSON", "knit_preferences=%7B"],
    ["is not encoded correctly", "knit_preferences=%"],
    ["is no object", store("dark")],
    ["has another version", store({ v: 2, theme: "dark" })],
    ["has no version", store({ theme: "dark" })],
  ])("The cookie %s", (_, cookies) => {
    expect(readPreferences(cookies)).toEqual(defaults);
  });
});

describe("The cookie of the preferences", () => {
  it("brings every choice back, and nothing else", () => {
    const [cookie = ""] = writePreferences(chosen, true).split(";");
    expect(readPreferences(cookie)).toEqual(chosen);
    expect(readPreferences(store({ v: 1, ...chosen, account: "ada" }))).toEqual(chosen);
  });

  it("belongs to the host, lives for a year, and is small", () => {
    const [content = "", ...attributes] = writePreferences(chosen, true).split("; ");
    expect(attributes).toEqual(["Path=/", "SameSite=Lax", "Max-Age=31536000", "Secure"]);
    expect(content.length).toBeLessThanOrEqual(256);
    expect(writePreferences(chosen, false)).not.toContain("Secure");
  });
});

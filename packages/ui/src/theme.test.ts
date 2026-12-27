import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

const css = await readFile(new URL("theme.css", import.meta.url), "utf8");

const THEMES = ["light", "dark"] as const;
type Theme = (typeof THEMES)[number];
type Pairs = readonly (readonly [string, string])[];
type Colors = Readonly<Record<string, Readonly<Record<Theme, string>>>>;

const TEXT = 4.5;
const CONTROL = 3;

/** Every pair of a text and its background in the shared parts and pages. */
const TEXTS: Pairs = [
  ...["ink", "bark", "berry", "berry-deep", "moss", "honey", "ember"].flatMap((text): Pairs => [
    [text, "wool"],
    [text, "linen"],
  ]),
  // Buttons, also under the pointer and while they are disabled.
  ["wool", "berry"],
  ["wool", "berry-deep"],
  ["wool", "bark"],
];

/** Every border or symbol that shows where a control is. */
const CONTROLS: Pairs = [
  ["seam", "wool"],
  ["seam", "linen"],
  ["berry", "wool"],
  ["berry", "linen"],
  ["ink", "wool"],
  ["ink", "linen"],
];

const SEASON_TEXTS: Pairs = [
  ["season", "wool"],
  ["season", "linen"],
  ["season", "season-soft"],
  ["ink", "season-soft"],
];

function readColors(block: string): Colors {
  const definitions = block.matchAll(
    /--color-([\w-]+): light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\);/g,
  );
  return Object.fromEntries(
    [...definitions].map(([, name = "", light = "", dark = ""]) => [name, { light, dark }]),
  );
}

function readBlock(start: string): string {
  const from = css.indexOf(start);
  if (from === -1) throw new Error(`There is no ${start} in the theme`);
  return css.slice(from, css.indexOf("}", from));
}

/** The relative luminance of WCAG 2.2. */
function luminance(color: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const value = Number.parseInt(color.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string): number {
  const [low = 0, high = 0] = [luminance(first), luminance(second)].toSorted((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

/** The pairs that are not readable. A color that is missing in a theme is one of them. */
function findWeakPairs(colors: Colors, pairs: Pairs, minimum: number): string[] {
  return THEMES.flatMap((theme) =>
    pairs
      .filter(([front, back]) => {
        const [first, second] = [colors[front]?.[theme], colors[back]?.[theme]];
        return first === undefined || second === undefined || contrast(first, second) < minimum;
      })
      .map(([front, back]) => `${front} on ${back} in ${theme}`),
  );
}

const base = readColors(readBlock("@theme {"));

// [test:app-shell/fr-001#1]
describe("Texts and controls are readable in the light, the dark and every season theme", () => {
  it("measures a contrast like WCAG", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
    expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });

  it("defines every color for both themes", () => {
    const definitions = readBlock("@theme {").matchAll(/--color-([\w-]+):/g);
    const names = [...definitions].map(([, name]) => name);
    expect(Object.keys(base)).toEqual(names);
    expect(names).toContain("wool");
  });

  it("has readable texts", () => {
    expect(findWeakPairs(base, TEXTS, TEXT)).toEqual([]);
  });

  it("has visible controls", () => {
    expect(findWeakPairs(base, CONTROLS, CONTROL)).toEqual([]);
  });

  it("has a readable theme for an unknown season, which is the classic one", () => {
    expect(findWeakPairs(base, SEASON_TEXTS, TEXT)).toEqual([]);
  });

  it.each(["spring", "summer", "autumn", "winter"])("has readable texts in %s", (season) => {
    const colors = readColors(readBlock(`[data-season="${season}"] {`));
    expect(Object.keys(colors)).toEqual(["season", "season-soft"]);
    expect(findWeakPairs({ ...base, ...colors }, SEASON_TEXTS, TEXT)).toEqual([]);
  });
});

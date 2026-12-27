import { randomBytes } from "node:crypto";

import { expect, it } from "vitest";

import { ADJECTIVES, NOUNS } from "./nickname-words.ts";
import { generateNickname } from "./nickname.ts";

/** The longest words, wherever they are in the lists. */
const findLongest = (words: readonly string[]) =>
  words.indexOf(words.toSorted((a, b) => b.length - a.length)[0] ?? "");

// [test:player-identity/fr-005#1]
it("makes a nickname of two words and four digits, with at most 24 characters", () => {
  expect(generateNickname(() => Buffer.from([0, 0, 0, 0, 0, 7]))).toBe(
    `${ADJECTIVES[0]}${NOUNS[0]}0007`,
  );
  for (let count = 0; count < 1000; count += 1) {
    const nickname = generateNickname(randomBytes);
    const [, adjective = "", noun = ""] = /^([A-Z][a-z]+)([A-Z][a-z]+)\d{4}$/.exec(nickname) ?? [];
    expect(ADJECTIVES).toContain(adjective);
    expect(NOUNS).toContain(noun);
  }
  const longest = Buffer.from([findLongest(ADJECTIVES), findLongest(NOUNS), 255, 255, 255, 255]);
  expect(generateNickname(() => longest).length).toBeLessThanOrEqual(24);
});

it.each([
  ["adjectives", ADJECTIVES],
  ["nouns", NOUNS],
])("has 256 different %s, so that each one is equally likely", (_name, words) => {
  expect(new Set(words).size).toBe(256);
  expect(words).toHaveLength(256);
});

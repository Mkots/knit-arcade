import { expect, it } from "vitest";

import { en } from "./en.ts";
import { findTexts } from "./index.ts";

// [test:meteor-rush/fr-015-language#1]
it("shows an unknown language in English", () => {
  expect(findTexts("tlh")).toEqual({ language: "en", texts: en });
  expect(findTexts("en-GB")).toEqual({ language: "en", texts: en });
  expect(findTexts("constructor").language).toBe("en");
});

it("shows a missing translation in English", () => {
  const { language, texts } = findTexts("de-AT", { en, de: { score: "Punkte" } });
  expect(language).toBe("de");
  expect(texts).toEqual({ ...en, score: "Punkte" });
});

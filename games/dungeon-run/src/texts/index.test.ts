import { expect, it } from "vitest";

import { en } from "./en.ts";
import { findLanguage } from "./index.ts";

it("takes the language of a locale, and English for everything that is missing", () => {
  expect(findLanguage("en-GB")).toEqual({ code: "en", texts: en });
  expect(findLanguage("xx")).toEqual({ code: "en", texts: en });
  const catalogs = new Map([["de", { loading: "Der Kerker wird geladen…" }]]);
  const { code, texts } = findLanguage("de-AT", catalogs);
  expect(code).toBe("de");
  expect(texts.loading).toBe("Der Kerker wird geladen…");
  expect(texts.tryAgain).toBe(en.tryAgain);
});

import { describe, expect, it } from "vitest";

import { shortenNumber } from "./short-number.ts";

// [test:app-shell/fr-006-short#1]
describe("A balance on a small screen", () => {
  it.each([
    [0, undefined],
    [99_999, undefined],
    [100_000, "100K"],
    [100_099, "100K"],
    [999_999, "999.9K"],
    [1_000_000, "1M"],
    [1_234_567, "1.2M"],
    [1_299_999, "1.2M"],
  ])("shortens %i to %s", (value, text) => {
    expect(shortenNumber(value, "en")).toBe(text);
  });
});

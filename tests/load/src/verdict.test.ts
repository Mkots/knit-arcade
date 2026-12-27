import { describe, expect, it } from "vitest";

import type { Judgement } from "./samples.ts";
import { decideVerdict, judgePunctuality } from "./verdict.ts";

const met: Judgement = { name: "a", unit: "ms", value: 1, limit: 2, met: true };
const missed: Judgement = { ...met, value: 3, met: false };

/** 100 commands, of which so many left the generator in time. */
const sendInTime = (count: number): number[] =>
  Array.from({ length: 100 }, (_, index) => (index < count ? 50 : 51));

const verdictFor = (count: number): string =>
  decideVerdict({ conditions: [judgePunctuality(sendInTime(count))], judgements: [met] });

describe("A load run", () => {
  it("passes or fails by its limits", () => {
    expect(decideVerdict({ conditions: [met], judgements: [met, met] })).toBe("passed");
    expect(decideVerdict({ conditions: [met], judgements: [met, missed] })).toBe("failed");
  });

  it("is invalid under wrong conditions, whatever it measured", () => {
    for (const judgements of [[met], [missed]]) {
      expect(decideVerdict({ conditions: [met, missed], judgements })).toBe("invalid");
    }
  });

  it("does not pass without a condition or a measure", () => {
    expect(decideVerdict({ conditions: [], judgements: [met] })).toBe("invalid");
    expect(decideVerdict({ conditions: [met], judgements: [] })).toBe("failed");
  });

  it("is invalid if the generator sends 97 percent of its commands in time", () => {
    expect(verdictFor(97)).toBe("invalid");
    expect(verdictFor(98)).toBe("invalid");
    expect(verdictFor(99)).toBe("passed");
    expect(judgePunctuality([]).met).toBe(false);
  });
});

import {
  seasonAnswerSchema,
  type SeasonDocument,
  seasonDocumentSchema,
  seasonResultsSchema,
} from "@knit-arcade/contracts";
import { describe, expect, it } from "vitest";

const levelTrackId = "0b1f6c1e-6c0c-4a37-9a50-6f0d9a4c2f10";
const document = {
  seasonId: "2027-02",
  name: { en: "Frost and Fibre" },
  description: { en: "The coldest month of the workshop." },
  theme: "winter",
  levelTrackId,
} satisfies SeasonDocument;

/** The fields that are wrong, as the refusal names them. */
const findWrong = (change: object): string[] => {
  const { error } = seasonDocumentSchema.safeParse({ ...document, ...change });
  return (error?.issues ?? []).flatMap(({ path, ...issue }) => {
    const names = issue.code === "unrecognized_keys" ? issue.keys : [];
    const field = path.map(String);
    return names.length === 0 ? [field.join(".")] : names.map((name) => [...field, name].join("."));
  });
};

describe("The definition of a season", () => {
  // [test:seasons/fr-015#1]
  it("is accepted with its five fields, and refused with every other one", () => {
    expect(seasonDocumentSchema.parse(document)).toEqual(document);
    expect(
      findWrong({ startsAt: "2027-02-03", endsAt: "2027-02-20", multiplier: 2000 }).toSorted(),
    ).toEqual(["endsAt", "multiplier", "startsAt"]);
    expect(findWrong({ name: { en: "Frost and Fibre", xx: "Frost" } })).toEqual(["name.xx"]);
    expect(findWrong({ theme: "halloween", levelTrackId: "the best" }).toSorted()).toEqual([
      "levelTrackId",
      "theme",
    ]);
  });

  it("does without a description and a level track", () => {
    const { seasonId, name, theme } = document;
    expect(seasonDocumentSchema.parse({ seasonId, name, theme })).toEqual({
      seasonId,
      name,
      theme,
      description: null,
      levelTrackId: null,
    });
  });

  it.each([
    { name: { en: "Ice" } },
    { name: { en: "n".repeat(60) } },
    { description: { en: "d".repeat(500) } },
    { seasonId: "2027-12" },
    { theme: "classic" },
  ])("is accepted with %o", (change) => {
    expect(findWrong(change)).toEqual([]);
  });

  it.each([
    [{ name: { en: "No" } }, "name.en"],
    [{ name: { en: "n".repeat(61) } }, "name.en"],
    [{ name: {} }, "name.en"],
    [{ name: undefined }, "name"],
    [{ description: { en: "" } }, "description.en"],
    [{ description: { en: "d".repeat(501) } }, "description.en"],
    [{ seasonId: "2027-13" }, "seasonId"],
    [{ seasonId: "2027-2" }, "seasonId"],
    [{ seasonId: "2027-02-01" }, "seasonId"],
  ])("is refused with %o", (change, field) => {
    expect(findWrong(change)).toEqual([field]);
  });
});

describe("The answers about seasons", () => {
  const answer = {
    now: "2027-02-01T00:04:00.000Z",
    season: {
      id: "2027-02",
      name: "Frost and Fibre",
      description: null,
      theme: "winter",
      startsAt: "2027-02-01T00:00:00.000Z",
      endsAt: "2027-03-01T00:00:00.000Z",
    },
    previous: { id: "2027-01", name: null, state: "closing" },
  };

  it("have the form of the contract", () => {
    expect(seasonAnswerSchema.parse(answer)).toEqual(answer);
    expect(seasonAnswerSchema.parse({ ...answer, previous: null }).previous).toBeNull();
    const results = {
      results: [
        { seasonId: "2027-01", name: null, level: 21, xp: 13_600, place: 14, nextMultiplier: 1200 },
      ],
      nextBefore: null,
    };
    expect(seasonResultsSchema.parse(results)).toEqual(results);
  });

  it("show the default for a theme of a later release", () => {
    const season = { ...answer.season, theme: "monsoon" };
    expect(seasonAnswerSchema.parse({ ...answer, season }).season.theme).toBe("classic");
  });
});

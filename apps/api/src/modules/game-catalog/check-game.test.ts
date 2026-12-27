import { describe, expect, it } from "vitest";

import { parseDocument } from "../administration/reasons.ts";
import { checkGame, gameSchema } from "./check-game.ts";

const picture = {
  path: "public/cms/a1.webp",
  width: 1200,
  height: 675,
  type: "image/webp",
  bytes: 48_213,
  alt: { en: "A ship made of wool" },
};
const square = { ...picture, width: 600, height: 600, alt: null };
const complete = {
  gameId: "meteor-rush",
  title: { en: "Meteor Rush" },
  shortDescription: { en: "Dodge the meteors." },
  description: { en: "Your ship is made of wool.\n\nThe meteors are not." },
  controls: { en: "Move with the arrow keys." },
  categoryId: "arcade",
  position: 10,
  cover: { landscape: picture, square },
  screenshots: [picture],
  entryUrl: "https://meteor-rush.example/",
  protocolVersions: [1],
  capabilities: ["diagnostics"],
  module: { id: "meteor-rush", major: 1 },
  maxScore: 2400,
  minDurationSeconds: 115,
  inputs: ["keyboard", "mouse", "touch"],
  state: "published",
};

const surroundings = {
  origins: { trusted: ["https://meteor-rush.example"], platform: "https://knit-arcade.example" },
  categoryExists: true,
};

/** Each reason as its field and its code. */
function check(change: object): string[] {
  const parsed = parseDocument(gameSchema, { ...complete, ...change });
  const reasons =
    parsed.status === "valid" ? checkGame(parsed.document, surroundings) : parsed.reasons;
  return reasons.map(({ field, code }) => `${field} ${code}`);
}

const text = (length: number) => ({ en: "x".repeat(length) });
const pictures = (length: number) => Array.from({ length }, () => picture);
const cover = (change: object) => ({ cover: { landscape: { ...picture, ...change }, square } });

// [test:game-catalog/fr-001#2]
describe("A complete definition of a game is accepted, and one with a value outside of its limits is not", () => {
  it("accepts a complete definition, and names each part that is missing", () => {
    expect(check({})).toEqual([]);
    for (const field of Object.keys(complete)) {
      expect(check({ [field]: undefined })).toEqual([`${field} required`]);
    }
    expect(check({ rating: 5 })).toEqual(["rating unknown_field"]);
  });

  it.each<[string, object[], [object, string][]]>([
    [
      "identifier",
      ["go", "a".repeat(40), "a-1"].map((gameId) => ({ gameId, module: { id: gameId, major: 1 } })),
      [
        [{ gameId: "a" }, "gameId too_short"],
        [{ gameId: "a".repeat(41) }, "gameId too_long"],
        ...["1-up", "Meteor", "meteor_rush", "meteor-", "a--b"].map((gameId): [object, string] => [
          { gameId },
          "gameId invalid",
        ]),
      ],
    ],
    [
      "title",
      [{ title: text(1) }, { title: text(40) }],
      [
        [{ title: { en: "  " } }, "title.en too_short"],
        [{ title: text(41) }, "title.en too_long"],
        [{ title: { en: "Fine", xx: "Unknown" } }, "title.xx unknown_field"],
        [{ title: {} }, "title.en required"],
      ],
    ],
    [
      "texts",
      [
        { shortDescription: text(1), description: text(1), controls: text(1) },
        { shortDescription: text(160), description: text(4000), controls: text(1000) },
      ],
      [
        [{ shortDescription: text(0) }, "shortDescription.en too_short"],
        [{ shortDescription: text(161) }, "shortDescription.en too_long"],
        [{ description: text(0) }, "description.en too_short"],
        [{ description: text(4001) }, "description.en too_long"],
        [{ controls: text(0) }, "controls.en too_short"],
        [{ controls: text(1001) }, "controls.en too_long"],
      ],
    ],
    [
      "position",
      [{ position: 0 }, { position: 9999 }],
      [
        [{ position: -1 }, "position out_of_range"],
        [{ position: 10_000 }, "position out_of_range"],
        [{ position: 1.5 }, "position invalid"],
      ],
    ],
    [
      "pictures",
      [{ screenshots: [] }, { screenshots: pictures(5) }, cover({ alt: text(200) })],
      [
        [{ screenshots: pictures(6) }, "screenshots too_long"],
        [cover({ alt: text(0) }), "cover.landscape.alt.en too_short"],
        [cover({ alt: text(201) }), "cover.landscape.alt.en too_long"],
        [cover({ width: 675 }), "cover.landscape invalid"],
        [{ cover: { landscape: picture, square: picture } }, "cover.square invalid"],
        [{ cover: { landscape: picture } }, "cover.square required"],
        [cover({ path: "https://elsewhere.example/a.png" }), "cover.landscape.path invalid"],
      ],
    ],
    [
      "address",
      [{ entryUrl: "https://meteor-rush.example/play?mode=calm" }],
      [
        [{ entryUrl: "http://meteor-rush.example/" }, "entryUrl invalid"],
        [{ entryUrl: "https://me:secret@meteor-rush.example/" }, "entryUrl invalid"],
        [{ entryUrl: "meteor-rush" }, "entryUrl invalid"],
        [{ entryUrl: "https://elsewhere.example/" }, "entryUrl origin_not_trusted"],
      ],
    ],
    [
      "protocol and capabilities",
      [{ protocolVersions: [1, 99] }, { capabilities: [] }],
      [
        [{ protocolVersions: [] }, "protocolVersions too_short"],
        [{ protocolVersions: [0] }, "protocolVersions.0 out_of_range"],
        [{ protocolVersions: [1, 1] }, "protocolVersions.1 invalid"],
        [{ protocolVersions: [99] }, "protocolVersions unsupported_protocol"],
        [{ capabilities: ["diagnostics", "wallet"] }, "capabilities.1 not_in_list"],
        [{ capabilities: ["diagnostics", "diagnostics"] }, "capabilities.1 invalid"],
      ],
    ],
    [
      "rules and limits of results",
      [
        { module: { id: "meteor-rush", major: 2 }, maxScore: 1, minDurationSeconds: 0 },
        { maxScore: 1_000_000, minDurationSeconds: 900 },
      ],
      [
        [{ module: { id: "Go", major: 1 } }, "module.id invalid"],
        [{ module: { id: "memory-grid", major: 1 } }, "module.id other_game"],
        [{ module: { id: "meteor-rush", major: 0 } }, "module.major out_of_range"],
        [{ maxScore: 0 }, "maxScore out_of_range"],
        [{ maxScore: 1_000_001 }, "maxScore out_of_range"],
        [{ minDurationSeconds: -1 }, "minDurationSeconds out_of_range"],
        [{ minDurationSeconds: 901 }, "minDurationSeconds out_of_range"],
      ],
    ],
    [
      "ways of input and state",
      [{ inputs: ["touch"] }, { state: "hidden" }, { state: "retired" }],
      [
        [{ inputs: [] }, "inputs too_short"],
        [{ inputs: ["gamepad"] }, "inputs.0 not_in_list"],
        [{ inputs: ["touch", "touch"] }, "inputs.1 invalid"],
        [{ state: "draft" }, "state not_in_list"],
      ],
    ],
  ])("keeps the limits of: %s", (_name, accepted, refused) => {
    for (const change of accepted) expect(check(change), JSON.stringify(change)).toEqual([]);
    for (const [change, reason] of refused) {
      expect(check(change), JSON.stringify(change)).toEqual([reason]);
    }
  });

  it("refuses a category that does not exist", () => {
    const parsed = gameSchema.parse(complete);
    expect(checkGame(parsed, { ...surroundings, categoryExists: false })).toMatchObject([
      { field: "categoryId", code: "unknown_reference" },
    ]);
  });
});

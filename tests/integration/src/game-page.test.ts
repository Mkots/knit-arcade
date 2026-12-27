import { errorEnvelopeSchema } from "@knit-arcade/contracts";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

import { type Catalog, describeGame, startCatalog } from "./game-catalog-support.ts";

let arcade: Catalog;

beforeAll(async () => {
  arcade = await startCatalog();
});
beforeEach(async () => {
  await arcade.clear();
  await arcade.addCategory("arcade", 10, "Arcade");
});
afterAll(() => arcade[Symbol.asyncDispose]());

it("answers everything that the page of an offered game shows", async () => {
  arcade.setNow("2027-01-10T09:00:00.000Z");
  await arcade.addGame("meteor-rush", { title: { en: "Meteor Rush" } });
  const { status, headers, body } = await arcade.get("/games/meteor-rush?locale=en");
  expect(status).toBe(200);
  expect(headers.get("cache-control")).toBe("private, no-store");
  const url = "https://assets.example/media/public/cms/cover.webp";
  expect(body).toEqual({
    status: "offered",
    game: {
      id: "meteor-rush",
      version: 1,
      title: "Meteor Rush",
      shortDescription: "Dodge the meteors.",
      description: "Your ship is made of wool.",
      controls: "Move with the arrow keys.",
      category: { id: "arcade", name: "Arcade" },
      cover: {
        landscape: { url, width: 1200, height: 675, alt: "A ship made of wool" },
        square: { url, width: 600, height: 600, alt: null },
      },
      screenshots: [],
      inputs: ["keyboard"],
      updatedAt: "2027-01-10T09:00:00.000Z",
      manifest: {
        id: "meteor-rush",
        title: "Meteor Rush",
        entryUrl: "https://games.example/meteor-rush/",
        protocolVersions: [1],
        capabilities: ["diagnostics"],
      },
    },
  });
});

// [test:game-catalog/fr-012#1]
it("only names a game that was published before", async () => {
  const id = await arcade.addGame("meteor-rush", { title: { en: "Meteor Rush" } });
  const withdrawn = { status: "withdrawn", game: { id: "meteor-rush", title: "Meteor Rush" } };
  for (const [index, state] of (["hidden", "retired"] as const).entries()) {
    const document = describeGame("meteor-rush", { title: { en: "Meteor Rush" }, state });
    // oxlint-disable no-await-in-loop
    await arcade.publishGame(id, index + 2, document);
    // Nothing says which of both it is.
    expect(await arcade.get("/games/meteor-rush")).toMatchObject({ status: 200, body: withdrawn });
    // oxlint-enable no-await-in-loop
  }
});

// [test:game-catalog/fr-012-unknown#1]
it("answers for a game that was only ever hidden exactly like for an unknown one", async () => {
  await arcade.addGame("planned", { state: "hidden" });
  const readFailure = async (gameId: string) => {
    const { status, headers, body } = await arcade.get(`/games/${gameId}`);
    const { requestId, ...error } = errorEnvelopeSchema.parse(body).error;
    expect(headers.get("x-request-id")).toBe(requestId);
    const names = [...headers.keys()].filter((name) => name !== "x-request-id");
    return { status, error, headers: names.map((name) => [name, headers.get(name)]) };
  };
  const planned = await readFailure("planned");
  expect(planned).toMatchObject({ status: 404, error: { code: "not_found" } });
  expect(planned).toEqual(await readFailure("unknown"));
});

import { gameListSchema } from "@knit-arcade/contracts";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

import { type Catalog, startCatalog } from "./game-catalog-support.ts";

let arcade: Catalog;

beforeAll(async () => {
  arcade = await startCatalog();
});
beforeEach(async () => {
  await arcade.clear();
  await arcade.addCategory("puzzles", 20, "Puzzles");
  await arcade.addCategory("arcade", 10, "Arcade");
  await arcade.addCategory("empty", 5, "Nothing yet");
});
afterAll(() => arcade[Symbol.asyncDispose]());

async function readList(query = "") {
  const { status, headers, body } = await arcade.get(`/games${query}`);
  expect(status).toBe(200);
  expect(headers.get("cache-control")).toBe("private, no-store");
  return gameListSchema.strict().parse(body);
}

// [test:game-catalog/fr-009#1]
it("shows exactly the published games in the order of the administrators", async () => {
  arcade.setNow("2027-01-10T09:00:00.000Z");
  await arcade.addGame("dungeon-run", { position: 30, title: { en: "Dungeon Run" } });
  await arcade.addGame("memory-grid", {
    position: 20,
    title: { en: "Memory Grid" },
    categoryId: "puzzles",
  });
  await arcade.addGame("meteor-rush", { position: 10, title: { en: "Meteor Rush" } });
  await arcade.addGame("planned", { position: 1, state: "hidden", categoryId: "empty" });
  await arcade.addGame("forgotten", { position: 1, state: "retired", categoryId: "empty" });

  const { games, categories } = await readList();
  expect(games.map(({ id }) => id)).toEqual(["meteor-rush", "memory-grid", "dungeon-run"]);
  expect(games[0]).toEqual({
    id: "meteor-rush",
    title: "Meteor Rush",
    shortDescription: "Dodge the meteors.",
    categoryId: "arcade",
    cover: {
      landscape: {
        url: "https://assets.example/media/public/cms/cover.webp",
        width: 1200,
        height: 675,
        alt: "A ship made of wool",
      },
      square: {
        url: "https://assets.example/media/public/cms/cover.webp",
        width: 600,
        height: 600,
        alt: null,
      },
    },
    updatedAt: "2027-01-10T09:00:00.000Z",
  });
  // Only categories with a published game, in their own order.
  expect(categories).toEqual([
    { id: "arcade", name: "Arcade" },
    { id: "puzzles", name: "Puzzles" },
  ]);
  // An unknown language is answered like none.
  expect(await readList("?locale=xx")).toEqual({ games, categories });

  const published = await arcade.inTransaction((tx) => arcade.catalog.publishedGames(tx));
  expect(published.toSorted((one, other) => one.id.localeCompare(other.id))).toEqual([
    { id: "dungeon-run", title: { en: "Dungeon Run" }, categoryId: "arcade" },
    { id: "memory-grid", title: { en: "Memory Grid" }, categoryId: "puzzles" },
    { id: "meteor-rush", title: { en: "Meteor Rush" }, categoryId: "arcade" },
  ]);
});

it("is empty without a published game", async () => {
  await arcade.addGame("planned", { state: "hidden" });
  expect(await readList()).toEqual({ games: [], categories: [] });
});

// [test:game-catalog/fr-009-order#1]
it("orders games with the same position by title, and then by identifier", async () => {
  // Each one would come first if the rule before it did not count.
  await arcade.addGame("zebra", { position: 10, title: { en: "apple" } });
  await arcade.addGame("yak", { position: 10, title: { en: "Berry" } });
  await arcade.addGame("cat", { position: 10, title: { en: "Cherry" } });
  await arcade.addGame("bee", { position: 10, title: { en: "Cherry" } });
  await arcade.addGame("ant", { position: 11, title: { en: "Aardvark" } });
  const { games } = await readList();
  expect(games.map(({ id }) => id)).toEqual(["zebra", "yak", "bee", "cat", "ant"]);
});

it("names games that were published once for other modules", async () => {
  await arcade.addGame("meteor-rush");
  await arcade.addGame("planned", { state: "hidden" });
  const titles = await arcade.inTransaction((tx) =>
    arcade.catalog.gameTitles(tx, ["meteor-rush", "planned", "unknown"]),
  );
  expect([...titles]).toEqual([
    [
      "meteor-rush",
      {
        title: { en: "The game meteor-rush" },
        state: "published",
        capabilities: ["diagnostics"],
        offered: true,
      },
    ],
  ]);
});

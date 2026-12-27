import { gameAnswerSchema, gameListSchema } from "@knit-arcade/contracts";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  type Catalog,
  describeGame,
  GAME_ORIGIN,
  PLATFORM_ORIGIN,
  startCatalog,
} from "./game-catalog-support.ts";
import { newId } from "./platform-stand-ins.ts";

let arcade: Catalog;

beforeAll(async () => {
  arcade = await startCatalog();
});
beforeEach(async () => {
  await arcade.clear();
  await arcade.addCategory("arcade");
});
afterAll(() => arcade[Symbol.asyncDispose]());

async function readTitles({ get }: Pick<Catalog, "get"> = arcade): Promise<string[]> {
  return gameListSchema.parse((await get("/games")).body).games.map(({ title }) => title);
}

async function readGame(gameId: string) {
  return gameAnswerSchema.parse((await arcade.get(`/games/${gameId}`)).body);
}

/** What is stored about games, except for the audit of the receiver. */
const readRows = async () => ({
  games: await arcade.database.selectFrom("platform.game").selectAll().orderBy("id").execute(),
  versions: await arcade.database
    .selectFrom("platform.game_version")
    .selectAll()
    .orderBy("game_id")
    .orderBy("version")
    .execute(),
});

const title = (en: string) => ({ title: { en } });

describe("A definition that breaks a rule", () => {
  // [test:game-catalog/fr-002#1]
  it("leaves the version before in force, and is accepted once it is right", async () => {
    const id = await arcade.addGame("meteor-rush", title("Meteor Rush"));
    const before = await readRows();

    const wrongForm = describeGame("meteor-rush", {
      ...title("x".repeat(41)),
      position: -1,
      entryUrl: "http://games.example/",
    });
    expect(await arcade.publishGame(id, 2, wrongForm)).toEqual([
      "definition_refused",
      "title.en too_long",
      "position out_of_range",
      "entryUrl invalid",
    ]);
    const wrongContent = describeGame("meteor-rush", {
      ...title("Changed"),
      capabilities: ["diagnostics", "wallet"],
      protocolVersions: [99],
    });
    expect(await arcade.publishGame(id, 2, wrongContent)).toEqual([
      "definition_refused",
      "protocolVersions unsupported_protocol",
      "capabilities.1 not_in_list",
    ]);
    expect(await readRows()).toEqual(before);
    expect(await readTitles()).toEqual(["Meteor Rush"]);

    const right = describeGame("meteor-rush", title("Changed"));
    expect(await arcade.publishGame(id, 2, right)).toEqual(["accepted"]);
    expect(await readTitles()).toEqual(["Changed"]);
  });

  // [test:game-catalog/fr-002-several#1]
  it("is refused with an unknown category and with an origin that is not trusted", async () => {
    const id = await arcade.addGame("meteor-rush", title("Meteor Rush"));
    const document = describeGame("meteor-rush", {
      categoryId: "puzzles",
      entryUrl: "https://elsewhere.example/",
    });
    expect(await arcade.publishGame(id, 2, document)).toEqual([
      "definition_refused",
      "categoryId unknown_reference",
      "entryUrl origin_not_trusted",
    ]);
    expect(await readTitles()).toEqual(["Meteor Rush"]);
  });
});

describe("The origin of a game", () => {
  // [test:game-catalog/fr-003#1]
  it("is never the one of the platform, or one that the operator does not trust", async () => {
    const id = newId();
    const onPlatform = { entryUrl: `${PLATFORM_ORIGIN}/meteor-rush/` };
    expect(await arcade.publishGame(id, 1, describeGame("meteor-rush", onPlatform))).toEqual([
      "definition_refused",
      "entryUrl origin_of_platform",
    ]);
    // Only the exact origin counts.
    for (const entryUrl of [
      "https://games.example:8443/",
      "https://games.example.evil.example/",
      "https://sub.games.example/",
    ]) {
      // oxlint-disable-next-line no-await-in-loop
      expect(await arcade.publishGame(id, 1, describeGame("meteor-rush", { entryUrl }))).toEqual([
        "definition_refused",
        "entryUrl origin_not_trusted",
      ]);
    }
    expect(await readTitles()).toEqual([]);

    // Nobody can open a hidden game, so its place can be prepared before the operator trusts it.
    const hidden = describeGame("meteor-rush", { ...onPlatform, state: "hidden" });
    expect(await arcade.publishGame(id, 1, hidden)).toEqual(["accepted"]);
  });

  // [test:game-catalog/fr-003-removed#1]
  it("is removed from the trusted ones, and the game is treated as hidden", async () => {
    await arcade.addGame("meteor-rush", title("Meteor Rush"));
    await arcade.addGame("memory-grid", { entryUrl: "https://moved.example/" });

    const later = arcade.start([GAME_ORIGIN]);
    expect(await readTitles(later)).toEqual(["Meteor Rush"]);
    expect((await later.get("/games/memory-grid")).body).toEqual({
      status: "withdrawn",
      game: { id: "memory-grid", title: "The game memory-grid" },
    });
    const { catalog } = later;
    await arcade.inTransaction(async (tx) => {
      expect(await catalog.requirePlayableGame(tx, "memory-grid")).toEqual({
        status: "not_playable",
      });
      // Not even for a session that is open.
      expect(await catalog.gameVersion(tx, "memory-grid", 1)).toBeUndefined();
      expect(await catalog.publishedGames(tx)).toMatchObject([{ id: "meteor-rush" }]);
      const titles = await catalog.gameTitles(tx, ["memory-grid"]);
      expect(titles.get("memory-grid")).toMatchObject({ state: "published", offered: false });
    });
  });
});

describe("The identifier of a game", () => {
  // [test:game-catalog/fr-004#1]
  it("belongs to one document for ever", async () => {
    const id = await arcade.addGame("meteor-rush", title("Meteor Rush"));
    const second = newId();
    expect(await arcade.publishGame(second, 9, describeGame("meteor-rush"))).toEqual([
      "definition_refused",
      "gameId not_unique",
    ]);
    expect(await arcade.publishGame(id, 2, describeGame("meteor-storm"))).toEqual([
      "definition_refused",
      "gameId not_changeable",
    ]);
    const retired = describeGame("meteor-rush", { ...title("Meteor Rush"), state: "retired" });
    expect(await arcade.publishGame(id, 2, retired)).toEqual(["accepted"]);
    expect(await arcade.publishGame(second, 10, describeGame("meteor-rush"))).toEqual([
      "definition_refused",
      "gameId not_unique",
    ]);
    expect(await readRows()).toMatchObject({
      games: [{ id: "meteor-rush", document_id: id, version: 2 }],
      versions: [{ version: 1 }, { version: 2 }],
    });
  });

  it("goes to exactly one of several documents that arrive at the same moment", async () => {
    const answers = await Promise.all(
      Array.from({ length: 5 }, () => arcade.publishGame(newId(), 1, describeGame("meteor-rush"))),
    );
    expect(answers.filter(([status]) => status === "accepted")).toHaveLength(1);
    expect(answers.filter(([, reason]) => reason === "gameId not_unique")).toHaveLength(4);
  });
});

// [test:game-catalog/fr-005#1]
describe("A version that is not newer than the accepted one", () => {
  it("is refused, or gets the first answer again if nothing differs", async () => {
    const id = newId();
    const document = describeGame("meteor-rush", title("Version 8"));
    expect(await arcade.publishGame(id, 8, document)).toEqual(["accepted"]);
    const before = await readRows();
    arcade.setNow("2027-01-11T09:00:00.000Z");

    const older = describeGame("meteor-rush", title("Version 7"));
    expect(await arcade.publishGame(id, 7, older)).toEqual(["version_outdated"]);
    expect(await arcade.publishGame(id, 8, older)).toEqual(["idempotency_conflict"]);
    const reordered = Object.fromEntries(Object.entries(document).toReversed());
    expect(await arcade.publish("game", id, 8, reordered)).toEqual(["accepted"]);
    expect(await readRows()).toEqual(before);
    expect(await readTitles()).toEqual(["Version 8"]);
  });

  it("is also refused by the catalog itself, whoever calls it", async () => {
    const documents = {
      game: describeGame("meteor-rush"),
      "game-category": { categoryId: "puzzles", name: { en: "Puzzles" }, position: 5 },
    };
    const others = {
      game: describeGame("meteor-rush", { position: 11 }),
      "game-category": { ...documents["game-category"], position: 6 },
    };
    const outdated = { status: "refused", reasons: [{ field: "", code: "version_outdated" }] };
    for (const name of ["game-category", "game"] as const) {
      const id = newId();
      const apply = (version: number, document: object) =>
        arcade.inTransaction((tx) => arcade.apply(tx, name, { id, version, document }));
      // oxlint-disable no-await-in-loop
      expect(await apply(8, documents[name])).toEqual({ status: "accepted" });
      expect(await apply(8, documents[name])).toEqual({ status: "accepted" });
      expect(await apply(7, documents[name])).toMatchObject(outdated);
      expect(await apply(8, others[name])).toMatchObject(outdated);
      expect(await apply(9, others[name])).toEqual({ status: "accepted" });
      // oxlint-enable no-await-in-loop
    }
  });
});

// [test:game-catalog/fr-006#1]
it("lets a hidden game be published, hidden again and retired, which is final", async () => {
  const id = await arcade.addGame("meteor-rush", { state: "hidden" });
  expect((await arcade.get("/games/meteor-rush")).status).toBe(404);
  const send = (version: number, state: "published" | "hidden" | "retired") =>
    arcade.publishGame(id, version, describeGame("meteor-rush", { state }));

  expect(await send(2, "published")).toEqual(["accepted"]);
  expect((await readGame("meteor-rush")).status).toBe("offered");
  expect(await send(3, "hidden")).toEqual(["accepted"]);
  expect((await readGame("meteor-rush")).status).toBe("withdrawn");
  expect(await send(4, "published")).toEqual(["accepted"]);
  expect((await readGame("meteor-rush")).status).toBe("offered");
  expect(await send(5, "retired")).toEqual(["accepted"]);

  const refused = ["definition_refused", "state not_changeable"];
  expect(await send(6, "published")).toEqual(refused);
  expect(await send(6, "hidden")).toEqual(refused);
  // Its texts can still be corrected.
  expect(await send(6, "retired")).toEqual(["accepted"]);
  expect((await readGame("meteor-rush")).status).toBe("withdrawn");
});

// [test:game-catalog/fr-008#1]
it("lets a category be renamed and moved, and never removed", async () => {
  await arcade.clear();
  const id = await arcade.addCategory("arcade", 10, "Arcade");
  await arcade.addCategory("puzzles", 20, "Puzzles");
  await arcade.addGame("meteor-rush");
  await arcade.addGame("memory-grid", { categoryId: "puzzles" });
  const readCategories = async () =>
    gameListSchema.parse((await arcade.get("/games")).body).categories.map(({ name }) => name);
  expect(await readCategories()).toEqual(["Arcade", "Puzzles"]);

  const publish = (version: number, change: object | null) =>
    arcade.publish(
      "game-category",
      id,
      version,
      change === null
        ? null
        : { categoryId: "arcade", name: { en: "Quick" }, position: 30, ...change },
    );
  expect(await publish(2, {})).toEqual(["accepted"]);
  expect(await readCategories()).toEqual(["Puzzles", "Quick"]);
  expect(await publish(3, null)).toEqual(["definition_refused", " withdrawal_not_possible"]);
  expect(await publish(3, { categoryId: "quick" })).toEqual([
    "definition_refused",
    "categoryId not_changeable",
  ]);
  for (const [change, reason] of [
    [{ name: {} }, "name.en required"],
    [{ name: { en: "" } }, "name.en too_short"],
    [{ name: { en: "x".repeat(41) } }, "name.en too_long"],
    [{ position: -1 }, "position out_of_range"],
    [{ position: 10_000 }, "position out_of_range"],
  ] as const) {
    // oxlint-disable-next-line no-await-in-loop
    expect(await publish(3, change)).toEqual(["definition_refused", reason]);
  }
  const other = { categoryId: "arcade", name: { en: "Other" }, position: 1 };
  expect(await arcade.publish("game-category", newId(), 1, other)).toEqual([
    "definition_refused",
    "categoryId not_unique",
  ]);
  for (const categoryId of ["a", "a".repeat(41), "Arcade"]) {
    const document = { ...other, categoryId };
    // oxlint-disable-next-line no-await-in-loop
    expect(await arcade.publish("game-category", newId(), 1, document)).toHaveLength(2);
  }
  expect(await readCategories()).toEqual(["Puzzles", "Quick"]);
});

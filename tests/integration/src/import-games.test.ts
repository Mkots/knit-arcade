import { execFile } from "node:child_process";
import { mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { gameListSchema } from "@knit-arcade/contracts";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { type Catalog, describeGame, GAME_ORIGIN, startCatalog } from "./game-catalog-support.ts";
import { newId } from "./platform-stand-ins.ts";

const PROGRAM = fileURLToPath(new URL("../../../apps/api/src/import-games.ts", import.meta.url));

const describeManifest = (id: string, title = `The manifest of ${id}`) => ({
  id,
  title,
  entryUrl: `${GAME_ORIGIN}/from-the-file/${id}/`,
  protocolVersions: [1, 2],
  capabilities: ["diagnostics", "play"],
});

let arcade: Catalog;

beforeAll(async () => {
  arcade = await startCatalog();
});
beforeEach(async () => {
  await arcade.clear();
  await arcade.addCategory("arcade");
});
afterAll(() => arcade[Symbol.asyncDispose]());

/** Runs the command of the operator with a file that has these entries. */
async function importGames(entries: readonly object[], ...names: readonly string[]) {
  await using directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-import-"));
  const file = join(directory.path, "games.json");
  await writeFile(file, JSON.stringify(entries));
  // The directory has to exist until the command ends.
  return await new Promise<{ succeeded: boolean; lines: string[] }>((resolve) => {
    execFile(
      process.execPath,
      [PROGRAM, file, ...names],
      { env: { DATABASE_URL: arcade.databaseUrl } },
      (error, stdout) => resolve({ succeeded: error === null, lines: stdout.trim().split("\n") }),
    );
  });
}

const readRows = () =>
  arcade.database.selectFrom("platform.game").selectAll().orderBy("id").execute();

const readTitles = async () =>
  gameListSchema.parse((await arcade.get("/games")).body).games.map(({ title }) => title);

// [test:game-catalog/fr-020#1]
describe("A file is imported twice", () => {
  it("adds the named games as hidden ones, and then changes nothing", async () => {
    await arcade.addGame("meteor-rush", { title: { en: "Meteor Rush" } });
    const [published] = await readRows();
    const entries = ["meteor-rush", "old-scarf", "sandbox"].map((id) => describeManifest(id));

    expect(await importGames(entries, "old-scarf", "meteor-rush")).toEqual({
      succeeded: true,
      lines: ["old-scarf: imported", "meteor-rush: unchanged"],
    });
    const rows = await readRows();
    expect(rows).toEqual([
      published,
      expect.objectContaining({
        id: "old-scarf",
        version: 0,
        state: "hidden",
        imported_manifest: describeManifest("old-scarf"),
        first_published_at: null,
      }),
    ]);
    // Visitors do not learn that it exists, so it still opens from the file.
    expect(await readTitles()).toEqual(["Meteor Rush"]);
    expect(await arcade.get("/games/old-scarf")).toMatchObject({ status: 404 });
    expect(await arcade.catalog.hasGame(arcade.database, "old-scarf")).toBe(false);

    const changed = ["meteor-rush", "old-scarf"].map((id) => describeManifest(id, "Changed"));
    expect(await importGames(changed, "old-scarf", "meteor-rush")).toEqual({
      succeeded: true,
      lines: ["old-scarf: unchanged", "meteor-rush: unchanged"],
    });
    expect(await readRows()).toEqual(rows);
  });

  it("does not bring back the manifest after a definition took its place", async () => {
    const entries = [describeManifest("old-scarf")];
    await importGames(entries, "old-scarf");
    const id = newId();
    const incomplete = { ...describeGame("old-scarf"), cover: undefined };
    expect(await arcade.publish("game", id, 1, incomplete)).toContain("definition_refused");
    expect(await readTitles()).toEqual([]);

    const complete = describeGame("old-scarf", { title: { en: "Old Scarf" } });
    expect(await arcade.publishGame(id, 1, complete)).toEqual(["accepted"]);
    expect(await readTitles()).toEqual(["Old Scarf"]);
    const rows = await readRows();
    expect(rows).toMatchObject([{ version: 1, definition: complete, imported_manifest: null }]);

    expect(await importGames(entries, "old-scarf")).toEqual({
      succeeded: true,
      lines: ["old-scarf: unchanged"],
    });
    expect(await readRows()).toEqual(rows);
  });
});

it("says which games it cannot import, and imports the others", async () => {
  const entries = [
    describeManifest("2-socks"),
    { ...describeManifest("plain"), entryUrl: "http://games.example/" },
    describeManifest("old-scarf"),
  ];
  expect(await importGames(entries, "2-socks", "plain", "missing", "old-scarf")).toEqual({
    succeeded: false,
    lines: ["2-socks: invalid", "plain: invalid", "missing: unknown", "old-scarf: imported"],
  });
  expect(await readRows()).toMatchObject([{ id: "old-scarf" }]);
});

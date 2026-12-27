import { sql } from "kysely";
import { afterAll, beforeAll, expect, it } from "vitest";

import { describeRefusal, startGameStorage } from "./game-storage-fixture.ts";

let platform: Awaited<ReturnType<typeof startGameStorage>>;
beforeAll(async () => {
  platform = await startGameStorage();
});
afterAll(() => platform[Symbol.asyncDispose]());

/** The rows of every table of the platform besides that of the saved games. A new table is included by itself. */
async function readOtherTables(): Promise<ReadonlyMap<string, readonly string[]>> {
  const { rows: tables } = await sql<{ name: string }>`
    select table_name as name from information_schema.tables
    where table_schema = 'platform' and table_name <> 'saved_game' order by 1
  `.execute(platform.database);
  const contents = await Promise.all(
    tables.map(async ({ name }) => {
      const { rows } = await sql<{ content: string }>`
        select t::text as content from ${sql.table(`platform.${name}`)} as t order by 1
      `.execute(platform.database);
      return [name, rows.map(({ content }) => content)] as const;
    }),
  );
  return new Map(contents);
}

// [test:game-storage/fr-010#1]
it("A document that claims a high score changes nothing of value", async () => {
  const player = await platform.createPlayer();
  const before = await readOtherTables();
  expect(before.get("wallet")).not.toEqual([]);
  await platform.saveWell(player, {
    document: { score: 999_999, beads: 1_000_000, xp: 98_000, items: ["golden-needle"] },
  });
  await platform.saveWell(player, { document: { score: 1 }, expectedRevision: 1 });
  expect((await platform.remove(player)).status).toBe(204);
  await platform.saveWell(player, { document: { score: 999_999 }, expectedRevision: 3 });
  expect(await readOtherTables()).toEqual(before);
});

// [test:game-storage/fr-012#1]
it("A document with a unique word leaves no trace in logs and public pages", async () => {
  const player = await platform.createPlayer();
  const other = await platform.createPlayer();
  const word = "zwirnspule";
  const document = { [word]: word };
  await platform.saveWell(player, { document, formatVersion: 2 });

  // Every way to fail.
  const broken = [
    await platform.save(player, { document: [word] }),
    await platform.save(player, { document, expectedRevision: 5 }),
    await platform.save(player, { document, expectedRevision: 1 }),
  ];
  expect(broken.map(({ status }) => status)).toEqual([400, 409, 409]);
  // PostgreSQL describes the whole row in this error.
  await sql`alter table platform.saved_game add constraint broken check (revision < 2) not valid`.execute(
    platform.database,
  );
  platform.advance(10_000);
  const failed = await platform.save(player, { document, formatVersion: 2, expectedRevision: 1 });
  expect(describeRefusal(failed)).toEqual([500, "internal_error"]);
  expect(JSON.stringify(failed.body)).not.toContain(word);
  await sql`alter table platform.saved_game drop constraint broken`.execute(platform.database);

  expect(platform.logs()).toContain("saved_game");
  expect(platform.logs()).not.toContain(word);
  const answers = await Promise.all(
    ["/v1/games", "/v1/games/yarn", "/v1/game-storage", "/v1/game-storage/yarn"].map((path) =>
      platform.send("GET", path, { token: other.token }),
    ),
  );
  const own = await platform.send("GET", "/v1/game-storage", { token: player.token });
  expect(JSON.stringify([...answers, own].map(({ body }) => body))).not.toContain(word);
});

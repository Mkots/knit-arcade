import { createDatabase, migrateToLatest, type SchemaChange } from "@knit-arcade/database";
import { startPostgres } from "@knit-arcade/test-services";
import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const create: SchemaChange = {
  up: async (database) => {
    await sql`create table player (name text, nickname text)`.execute(database);
  },
};
const expand: SchemaChange = {
  up: async (database) => {
    await sql`alter table player add column level int`.execute(database);
  },
};
const contract: SchemaChange = {
  contracts: true,
  up: async (database) => {
    await sql`alter table player drop column nickname`.execute(database);
  },
};

describe("The schema of a later release", () => {
  let postgres: Awaited<ReturnType<typeof startPostgres>>;
  let database: ReturnType<typeof createDatabase>;

  beforeAll(async () => {
    postgres = await startPostgres();
    database = createDatabase({ url: postgres.getConnectionUri(), onError: () => {} });
  });
  beforeEach(async () => {
    await sql`drop schema public cascade`.execute(database);
    await sql`create schema public`.execute(database);
  });
  afterAll(async () => {
    await database.destroy();
    await postgres.stop();
  });

  const readColumns = async () => {
    const { rows } = await sql<{ name: string }>`
      select column_name as name from information_schema.columns
      where table_name = 'player' order by ordinal_position`.execute(database);
    return rows.map(({ name }) => name);
  };

  it("is accepted by the release before if it was only expanded", async () => {
    const before = { "1-create": create };
    expect(await migrateToLatest(database, before)).toEqual(["1-create"]);
    expect(await migrateToLatest(database, { ...before, "2-expand": expand })).toEqual([
      "2-expand",
    ]);

    expect(await migrateToLatest(database, before)).toEqual([]);
    expect(await readColumns()).toEqual(["name", "nickname", "level"]);
    expect(await migrateToLatest(database, { ...before, "2-expand": expand })).toEqual([]);
  });

  // [test:production-infrastructure/fr-028-schema#1]
  it("is refused by the release before if it was contracted, and names the migration", async () => {
    const before = { "1-create": create, "2-expand": expand };
    const later = { ...before, "3-contract": contract };
    await migrateToLatest(database, later);

    await expect(migrateToLatest(database, before)).rejects.toThrow("3-contract");
    await expect(migrateToLatest(database, { "1-create": create })).rejects.toThrow("3-contract");
    expect(await readColumns()).toEqual(["name", "level"]);
    expect(await migrateToLatest(database, later)).toEqual([]);
  });

  it("is migrated once if two releases do it at the same time", async () => {
    const other = createDatabase({ url: postgres.getConnectionUri(), onError: () => {} });
    const slow: SchemaChange = {
      up: async (transaction) => {
        await sql`select pg_sleep(0.5)`.execute(transaction);
        await create.up(transaction);
      },
    };
    const changes = { "1-create": slow };
    const applied = await Promise.all([
      migrateToLatest(database, changes),
      migrateToLatest(other, changes),
    ]).finally(() => other.destroy());
    expect(applied.flat()).toEqual(["1-create"]);
  });

  // [test:production-infrastructure/fr-012-migrator#1]
  it("has no trace of a contracting migration that failed", async () => {
    const before = { "1-create": create };
    await migrateToLatest(database, before);
    const broken: SchemaChange = {
      contracts: true,
      up: async (transaction) => {
        await contract.up(transaction);
        await sql`select missing`.execute(transaction);
      },
    };
    await expect(migrateToLatest(database, { ...before, "2-broken": broken })).rejects.toThrow(
      "missing",
    );

    expect(await readColumns()).toEqual(["name", "nickname"]);
    expect(await migrateToLatest(database, before)).toEqual([]);
  });
});

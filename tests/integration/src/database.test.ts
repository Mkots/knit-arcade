import { execFile, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { createDatabase, type Database } from "@knit-arcade/database";
import { migrate, startPostgres } from "@knit-arcade/test-services";
import { sql } from "kysely";
import { afterEach, beforeEach, expect, it } from "vitest";

const databasePackage = fileURLToPath(new URL("../../../packages/database", import.meta.url));

let postgres: Awaited<ReturnType<typeof startPostgres>>;
let url: string;
let database: Database;

beforeEach(async () => {
  postgres = await startPostgres();
  url = postgres.getConnectionUri();
  database = createDatabase({ url, onError: () => {} });
});

afterEach(async () => {
  await database.destroy();
  await postgres.stop();
});

/** The command that a contributor uses, as a process of its own. */
async function runMigrations(): Promise<string> {
  const { stdout } = await promisify(execFile)("pnpm", ["--silent", "run", "db:migrate"], {
    cwd: databasePackage,
    env: { ...process.env, DATABASE_URL: url },
  });
  return stdout.trim();
}

function verifyTypes(): { status: number | null; output: string } {
  const { status, stdout, stderr } = spawnSync("pnpm", ["run", "db:codegen:check"], {
    cwd: databasePackage,
    env: { ...process.env, DATABASE_URL: url },
    encoding: "utf8",
  });
  return { status, output: stdout + stderr };
}

// [test:engineering-foundation/fr-021#1]
it("applies each migration once, also if several processes migrate at the same time", async () => {
  const runs = await Promise.all([runMigrations(), runMigrations(), runMigrations()]);
  expect(runs.toSorted()).toEqual([
    "Applied 0001-create-platform-schema, 0002-create-outbox, 0003-create-game-sessions, 0004-create-identity, 0005-create-administration, 0006-create-ledger, 0007-create-game-catalog, 0008-create-shop, 0009-create-currency-exchange, 0010-create-content, 0011-create-daily-rewards, 0012-create-player-profile, 0013-create-seasons, 0014-create-progression, 0015-create-saved-game, 0016-create-loyalty, 0017-create-tournaments, 0018-create-leaderboards, 0019-create-achievements, 0020-create-daily-quests, 0021-create-web-vital-count",
    "The schema is current",
    "The schema is current",
  ]);
  expect(await runMigrations()).toBe("The schema is current");
  const { rows } = await sql`
    select schema_name from information_schema.schemata where schema_name = 'platform'
  `.execute(database);
  expect(rows).toEqual([{ schema_name: "platform" }]);
});

// [test:engineering-foundation/fr-022#1]
it("accepts the committed types for the migrated schema", async () => {
  await migrate(url);
  expect(verifyTypes().status).toBe(0);
});

// [test:engineering-foundation/fr-022-drift#1]
it("notices that the schema and the committed types differ, and says what to do", async () => {
  await migrate(url);
  await sql`create table platform.planted (id integer primary key)`.execute(database);
  const { status, output } = verifyTypes();
  expect(status).toBe(1);
  expect(output).toContain("pnpm db:codegen");
});

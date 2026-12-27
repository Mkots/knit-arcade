import { sql } from "kysely";
import { type Migration, Migrator } from "kysely/migration";

import type { Database } from "./connection.ts";
import * as createPlatformSchema from "./migrations/0001-create-platform-schema.ts";
import * as createOutbox from "./migrations/0002-create-outbox.ts";
import * as createGameSessions from "./migrations/0003-create-game-sessions.ts";
import * as createIdentity from "./migrations/0004-create-identity.ts";
import * as createAdministration from "./migrations/0005-create-administration.ts";
import * as createLedger from "./migrations/0006-create-ledger.ts";
import * as createGameCatalog from "./migrations/0007-create-game-catalog.ts";
import * as createShop from "./migrations/0008-create-shop.ts";
import * as createCurrencyExchange from "./migrations/0009-create-currency-exchange.ts";
import * as createContent from "./migrations/0010-create-content.ts";
import * as createDailyRewards from "./migrations/0011-create-daily-rewards.ts";
import * as createPlayerProfile from "./migrations/0012-create-player-profile.ts";
import * as createSeasons from "./migrations/0013-create-seasons.ts";
import * as createProgression from "./migrations/0014-create-progression.ts";
import * as createSavedGame from "./migrations/0015-create-saved-game.ts";
import * as createLoyalty from "./migrations/0016-create-loyalty.ts";
import * as createTournaments from "./migrations/0017-create-tournaments.ts";
import * as createLeaderboards from "./migrations/0018-create-leaderboards.ts";
import * as createAchievements from "./migrations/0019-create-achievements.ts";
import * as createDailyQuests from "./migrations/0020-create-daily-quests.ts";
import * as createWebVitalCount from "./migrations/0021-create-web-vital-count.ts";

/** A change of the schema. */
export interface SchemaChange extends Migration {
  /** The release before cannot work with the schema afterwards, for example because a column is gone. */
  readonly contracts?: boolean;
}

/** Every migration in its order. An entry never changes after it was merged. */
export const MIGRATIONS: Readonly<Record<string, SchemaChange>> = {
  "0001-create-platform-schema": createPlatformSchema,
  "0002-create-outbox": createOutbox,
  "0003-create-game-sessions": createGameSessions,
  "0004-create-identity": createIdentity,
  "0005-create-administration": createAdministration,
  "0006-create-ledger": createLedger,
  "0007-create-game-catalog": createGameCatalog,
  "0008-create-shop": createShop,
  "0009-create-currency-exchange": createCurrencyExchange,
  "0010-create-content": createContent,
  "0011-create-daily-rewards": createDailyRewards,
  "0012-create-player-profile": createPlayerProfile,
  "0013-create-seasons": createSeasons,
  "0014-create-progression": createProgression,
  "0015-create-saved-game": createSavedGame,
  "0016-create-loyalty": createLoyalty,
  "0017-create-tournaments": createTournaments,
  "0018-create-leaderboards": createLeaderboards,
  "0019-create-achievements": createAchievements,
  "0020-create-daily-quests": createDailyQuests,
  "0021-create-web-vital-count": createWebVitalCount,
};

/**
 * Brings the database to the current schema and returns the names of the applied migrations.
 * Kysely holds a lock meanwhile, so several processes can call this at once.
 *
 * A later release may have applied migrations that are not in the list. They are accepted if they only expanded the
 * schema, so that an earlier release can return.
 */
// [impl:engineering-foundation/fr-021#1]
export async function migrateToLatest(
  database: Database,
  migrations: Readonly<Record<string, SchemaChange>> = MIGRATIONS,
): Promise<string[]> {
  const later = await readLaterMigrations(database, migrations);
  const migrator = new Migrator({
    db: database,
    provider: {
      getMigrations: () =>
        Promise.resolve({ ...markContractions(migrations), ...Object.fromEntries(later) }),
    },
  });
  const { error, results = [] } = await migrator.migrateToLatest();
  if (error !== undefined) throw error;
  return results.map(({ migrationName }) => migrationName);
}

/** Notes a contracting migration in the transaction that applies it, for releases that do not know it. */
function markContractions(
  migrations: Readonly<Record<string, SchemaChange>>,
): Record<string, Migration> {
  return Object.fromEntries(
    Object.entries(migrations).map(([name, change]) => {
      if (change.contracts !== true) return [name, change];
      const up: Migration["up"] = async (transaction) => {
        await change.up(transaction);
        await sql`create table if not exists public.contracting_migration (name text primary key)`.execute(
          transaction,
        );
        await sql`insert into public.contracting_migration values (${name})`.execute(transaction);
      };
      return [name, { up }];
    }),
  );
}

/** Finds the applied migrations that this release does not know, or throws if one of them contracted the schema. */
async function readLaterMigrations(
  database: Database,
  known: Readonly<Record<string, SchemaChange>>,
): Promise<[string, Migration][]> {
  const applied = await readNames(database, "public.kysely_migration");
  const later = applied.filter((name) => !Object.hasOwn(known, name));
  const contracting = new Set(await readNames(database, "public.contracting_migration"));
  const refused = later.filter((name) => contracting.has(name));
  if (refused.length > 0) {
    throw new Error(`This release does not work with the schema after ${refused.join(", ")}`);
  }
  // Kysely demands an entry for each applied migration, but never runs it again.
  return later.map((name) => [name, { up: () => Promise.resolve() }]);
}

async function readNames(database: Database, table: string): Promise<string[]> {
  const { rows } = await sql<{ present: boolean }>`
    select to_regclass(${table}) is not null as present`.execute(database);
  if (rows[0]?.present !== true) return [];
  const names = await sql<{ name: string }>`
    select name from ${sql.table(table)} order by name`.execute(database);
  return names.rows.map(({ name }) => name);
}

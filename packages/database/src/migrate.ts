import { type Migration, Migrator } from "kysely/migration";

import type { Database } from "./connection.ts";
import * as createPlatformSchema from "./migrations/0001-create-platform-schema.ts";

/** Every migration in its order. An entry never changes after it was merged. */
const MIGRATIONS: Record<string, Migration> = {
  "0001-create-platform-schema": createPlatformSchema,
};

/**
 * Brings the database to the current schema and returns the names of the applied migrations.
 * Kysely holds a lock meanwhile, so several processes can call this at once.
 */
// [impl:engineering-foundation/fr-021#1]
export async function migrateToLatest(database: Database): Promise<string[]> {
  const migrator = new Migrator({
    db: database,
    provider: { getMigrations: () => Promise.resolve(MIGRATIONS) },
  });
  const { error, results = [] } = await migrator.migrateToLatest();
  if (error !== undefined) throw error;
  return results.map(({ migrationName }) => migrationName);
}

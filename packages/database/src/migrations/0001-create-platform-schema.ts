import type { Kysely } from "kysely";

/** The tables of the platform live in a schema of their own, apart from extensions and the migrator. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema.createSchema("platform").execute();
}

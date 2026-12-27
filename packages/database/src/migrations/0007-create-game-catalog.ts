import { type Kysely, sql } from "kysely";

/** Games, all of their accepted versions, and categories. See specs/005-game-catalog/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.game_category (
      id text primary key,
      document_id uuid not null unique,
      version integer not null check (version > 0),
      definition jsonb not null,
      position integer not null check (position between 0 and 9999),
      accepted_at timestamptz(3) not null,
      accepted_by uuid
    )`.execute(database);

  // Version 0 is a game from the file of an operator, which was never published.
  await sql`
    create table platform.game (
      id text primary key,
      document_id uuid unique,
      version integer not null check (version >= 0),
      state text not null check (state in ('published', 'hidden', 'retired')),
      category_id text references platform.game_category,
      position integer not null check (position between 0 and 9999),
      definition jsonb,
      imported_manifest jsonb,
      first_published_at timestamptz(3),
      accepted_at timestamptz(3) not null,
      accepted_by uuid,
      constraint game_definition check (
        num_nonnulls(document_id, category_id, definition) = case version when 0 then 0 else 3 end
      ),
      constraint game_import check (
        (imported_manifest is not null) = (version = 0) and (version > 0 or state = 'hidden')
      ),
      constraint game_publication check (state <> 'published' or first_published_at is not null)
    )`.execute(database);
  await sql`
    create index on platform.game (position, id) where state = 'published'`.execute(database);

  await sql`
    create table platform.game_version (
      game_id text not null references platform.game,
      version integer not null check (version > 0),
      definition jsonb not null,
      accepted_at timestamptz(3) not null,
      accepted_by uuid,
      primary key (game_id, version)
    )`.execute(database);
}

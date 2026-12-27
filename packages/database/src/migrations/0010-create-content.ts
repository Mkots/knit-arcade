import { type Kysely, sql } from "kysely";

/** Banners, promo tiles and pages in force, and previews of drafts. See specs/024-lobby-content/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.content_entry (
      kind text not null check (kind in ('banner', 'promotion', 'page')),
      id uuid not null,
      version integer not null check (version > 0),
      state text not null check (state in ('published', 'withdrawn')),
      document jsonb not null,
      slug text,
      starts_at timestamptz(3),
      ends_at timestamptz(3),
      published_by uuid,
      first_published_at timestamptz(3) not null,
      updated_at timestamptz(3) not null,
      primary key (kind, id),
      constraint content_entry_slug check ((slug is not null) = (kind = 'page')),
      constraint content_entry_period check (
        starts_at < ends_at and (kind <> 'page' or num_nonnulls(starts_at, ends_at) = 0)
      )
    )`.execute(database);
  // Decides between two pages that are published at the same time.
  await sql`
    create unique index content_entry_published_slug on platform.content_entry (slug)
      where kind = 'page' and state = 'published'`.execute(database);
  await sql`
    create index on platform.content_entry (kind, ends_at) where state = 'published'`.execute(
    database,
  );

  await sql`
    create table platform.content_preview (
      token_hash bytea primary key check (length(token_hash) = 32),
      kind text not null check (kind in ('banner', 'promotion', 'page')),
      document_id uuid not null,
      version integer not null check (version > 0),
      document jsonb not null,
      created_by uuid not null,
      expires_at timestamptz(3) not null
    )`.execute(database);
  await sql`create index on platform.content_preview (expires_at)`.execute(database);
}

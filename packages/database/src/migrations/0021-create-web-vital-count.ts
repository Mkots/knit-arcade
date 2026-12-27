import { type Kysely, sql } from "kysely";

/** Counts of measured visits. See specs/028-platform-quality/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  // Nothing about a visitor may ever be added here, see FR-015.
  await sql`
    create table platform.web_vital_count (
      day date not null,
      page_type text not null check (page_type in (
        'lobby', 'game', 'player', 'tournament', 'editorial', 'play'
      )),
      device text not null check (device in ('phone', 'desktop')),
      metric text not null check (metric in ('lcp', 'inp', 'cls')),
      bucket smallint not null check (bucket between 0 and 10),
      count bigint not null check (count > 0),
      primary key (day, page_type, device, metric, bucket)
    )`.execute(database);
}

import { type Kysely, sql } from "kysely";

/** Items, who owns them, and the outcome of each grant. See specs/015-shop/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.item (
      id uuid primary key,
      type text not null check (type in ('avatar', 'frame', 'background')),
      rarity text not null check (rarity in ('common', 'rare', 'epic')),
      origin text not null check (origin in ('shop', 'level', 'starter')),
      is_default boolean not null default false,
      state text not null check (state in ('published', 'withdrawn')),
      name jsonb not null check (name ? 'en'),
      description jsonb not null check (description ? 'en'),
      picture jsonb not null,
      sale_starts_at timestamptz(3),
      sale_ends_at timestamptz(3),
      accepted_at timestamptz(3) not null,
      constraint item_default check (origin = 'starter' or not is_default),
      constraint item_starter_stays check (origin <> 'starter' or state = 'published'),
      constraint item_sale check (
        (sale_starts_at is not null) = (origin = 'shop')
        and (sale_ends_at is null or sale_ends_at > sale_starts_at)
        and (sale_ends_at is null or origin = 'shop')
      )
    )`.execute(database);
  await sql`
    create unique index item_one_default on platform.item (type) where is_default
  `.execute(database);
  await sql`
    create index item_for_sale on platform.item (sale_starts_at desc)
    where origin = 'shop' and state = 'published'`.execute(database);

  // The primary key is what makes an item unique for a player, whatever purchases and grants run at the same time.
  await sql`
    create table platform.owned_item (
      account_id uuid not null,
      item_id uuid not null references platform.item,
      acquired_at timestamptz(3) not null,
      source text not null check (source in ('purchase', 'level')),
      operation_id uuid,
      price_stitches integer check (price_stitches > 0),
      balance_after integer check (balance_after >= 0),
      ledger_transaction_id uuid,
      primary key (account_id, item_id),
      unique (account_id, operation_id),
      constraint owned_item_purchase check (
        (operation_id is not null) = (source = 'purchase')
        and (price_stitches is not null) = (source = 'purchase')
        and (balance_after is not null) = (source = 'purchase')
        and (ledger_transaction_id is not null) = (source = 'purchase')
      )
    )`.execute(database);

  await sql`
    create table platform.item_grant (
      account_id uuid not null,
      source text not null check (source in ('level')),
      source_key text not null check (char_length(source_key) between 1 and 140),
      item_id uuid not null references platform.item,
      outcome text not null check (outcome in ('granted', 'compensated')),
      ledger_transaction_id uuid,
      granted_at timestamptz(3) not null,
      primary key (account_id, source, source_key),
      constraint item_grant_compensation check (
        (ledger_transaction_id is not null) = (outcome = 'compensated')
      )
    )`.execute(database);
}

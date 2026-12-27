import { type Kysely, sql } from "kysely";

/** Each exchange, for the limit of a day and for repeated requests. See specs/010-currency-exchange/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.currency_exchange (
      transaction_id uuid primary key references platform.ledger_transaction,
      account_id uuid not null references platform.wallet,
      request_key uuid not null,
      day date not null,
      stitches integer not null check (stitches between 100 and 10000 and stitches % 100 = 0),
      beads integer not null check (beads > 0),
      created_at timestamptz(3) not null,
      unique (account_id, request_key)
    )`.execute(database);
  await sql`
    create index currency_exchange_day on platform.currency_exchange (account_id, day)
  `.execute(database);
}

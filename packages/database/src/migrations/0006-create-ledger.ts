import { type Kysely, sql } from "kysely";

/** Wallets and the ledger of beads and stitches. See specs/008-wallet/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await createWallet(database);
  await createLedger(database);
  await createRecords(database);
  await refuseChanges(database);
  await checkSums(database);
  await openWallets(database);
}

/** The largest whole number that JavaScript holds exactly. */
const LIMIT = sql.raw("9007199254740991");

async function createWallet(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.wallet (
      account_id uuid primary key references platform.account,
      beads bigint not null check (beads between 0 and ${LIMIT}),
      stitches bigint not null check (stitches between 0 and ${LIMIT}),
      last_sequence bigint not null default 0 check (last_sequence >= 0),
      closed_at timestamptz(3),
      constraint wallet_closed_empty check (closed_at is null or (beads = 0 and stitches = 0))
    )`.execute(database);
}

async function createLedger(database: Kysely<unknown>): Promise<void> {
  // The foreign key leads to the wallet, because one to the account would lock it after the wallet.
  await sql`
    create table platform.ledger_transaction (
      id uuid primary key,
      key text not null unique check (char_length(key) between 1 and 200),
      kind text not null check (kind in (
        'starting_grant', 'email_bonus', 'daily_refill', 'level_reward', 'session_stake',
        'session_continue', 'session_payout', 'session_refund', 'continue_refund',
        'tournament_entry', 'tournament_prize', 'tournament_refund', 'escrow_forfeit',
        'loyalty_session', 'loyalty_activity', 'loyalty_tournament', 'loyalty_season_topup',
        'reward_bundle', 'item_compensation', 'shop_purchase', 'calendar_buyback', 'exchange',
        'admin_adjustment', 'account_closure'
      )),
      account_id uuid references platform.wallet,
      sequence bigint check (sequence > 0),
      reference_type text not null check (reference_type in (
        'account', 'day', 'game_session', 'tournament', 'item', 'grant', 'command', 'exchange'
      )),
      reference_id text not null check (char_length(reference_id) between 1 and 200),
      game_id text,
      posting_count smallint not null check (posting_count between 2 and 4),
      created_at timestamptz(3) not null,
      unique (account_id, sequence),
      constraint ledger_transaction_player check (
        (account_id is null) = (kind = 'escrow_forfeit')
        and (sequence is null) = (account_id is null)
      ),
      constraint ledger_transaction_game check (
        (game_id is not null) = (reference_type = 'game_session')
      )
    )`.execute(database);
  await sql`
    create index on platform.ledger_transaction (reference_type, reference_id)
  `.execute(database);

  await sql`
    create table platform.ledger_posting (
      transaction_id uuid not null references platform.ledger_transaction,
      position smallint not null check (position >= 1),
      side text not null check (side in ('player', 'issuance', 'sink', 'games', 'escrow')),
      account_id uuid,
      tournament_id uuid,
      currency text not null check (currency in ('beads', 'stitches')),
      amount bigint not null check (amount <> 0),
      balance_after bigint check (balance_after between 0 and ${LIMIT}),
      primary key (transaction_id, position),
      unique (transaction_id, side, currency),
      constraint ledger_posting_side check (
        (account_id is not null) = (side = 'player')
        and (balance_after is not null) = (side = 'player')
        and (tournament_id is not null) = (side = 'escrow')
      ),
      constraint ledger_posting_currency check (
        currency = 'beads' or side not in ('games', 'escrow')
      )
    )`.execute(database);
  await sql`
    create index on platform.ledger_posting (account_id, currency) where account_id is not null
  `.execute(database);

  await sql`
    create table platform.ledger_escrow (
      tournament_id uuid primary key,
      beads bigint not null check (beads between 0 and ${LIMIT})
    )`.execute(database);
}

/** What belongs to a transaction and may be erased, and the reports of the daily check. */
async function createRecords(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.wallet_correction (
      transaction_id uuid primary key references platform.ledger_transaction,
      administrator_id uuid not null,
      reason text check (char_length(reason) between 10 and 500)
    )`.execute(database);
  await sql`
    create table platform.wallet_refill (
      account_id uuid not null references platform.wallet,
      day date not null,
      request_key uuid not null,
      transaction_id uuid not null references platform.ledger_transaction,
      primary key (account_id, day),
      unique (account_id, request_key)
    )`.execute(database);
  await sql`
    create table platform.ledger_check (
      day date primary key,
      finished_at timestamptz(3) not null,
      checked_balances integer not null check (checked_balances >= 0),
      difference_count integer not null check (difference_count >= 0),
      differences jsonb not null check (jsonb_typeof(differences) = 'array')
    )`.execute(database);
}

/** A recorded transaction stays as it is, whoever asks. */
// [impl:wallet/fr-002#1]
async function refuseChanges(database: Kysely<unknown>): Promise<void> {
  await sql`
    create function platform.refuse_ledger_change() returns trigger
    language plpgsql as $$
    begin
      raise exception 'The ledger refuses to % recorded rows', lower(tg_op)
        using errcode = 'restrict_violation';
    end
    $$`.execute(database);
  for (const table of ["platform.ledger_transaction", "platform.ledger_posting"]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one connection runs them one after the other
    await sql`
      create trigger ledger_is_append_only before update or delete or truncate on ${sql.table(table)}
      for each statement execute function platform.refuse_ledger_change()`.execute(database);
  }
  // Production grants these rights on every new table by default. The role is missing in development and in tests.
  await sql`
    do $$
    begin
      if exists (select from pg_roles where rolname = 'knit_api') then
        revoke update, delete, truncate
          on platform.ledger_transaction, platform.ledger_posting from knit_api;
      end if;
    end
    $$`.execute(database);
}

/**
 * Looks at each transaction at the commit, when all of its postings are there. Their number is part of the transaction, so that none
 * can be added later.
 */
async function checkSums(database: Kysely<unknown>): Promise<void> {
  await sql`
    create function platform.check_ledger_transaction() returns trigger
    language plpgsql as $$
    declare
      checked uuid := case tg_table_name
        when 'ledger_posting' then (to_jsonb(new) ->> 'transaction_id')::uuid
        else (to_jsonb(new) ->> 'id')::uuid
      end;
      is_complete boolean;
      is_balanced boolean;
    begin
      select recorded.posting_count = count(posting.position)
        and count(*) filter (
          where posting.account_id is distinct from recorded.account_id and posting.side = 'player'
        ) = 0
        and (count(*) filter (where posting.side = 'player') > 0) = (recorded.account_id is not null)
      into is_complete
      from platform.ledger_transaction as recorded
      left join platform.ledger_posting as posting on posting.transaction_id = recorded.id
      where recorded.id = checked
      group by recorded.id;

      select coalesce(bool_and(total = 0), true) into is_balanced from (
        select sum(amount) as total from platform.ledger_posting
        where transaction_id = checked group by currency
      ) as sums;

      if not is_complete then
        raise exception 'The postings of the transaction % do not belong to it', checked
          using errcode = 'check_violation';
      end if;
      if not is_balanced then
        raise exception 'The postings of the transaction % do not add up to 0', checked
          using errcode = 'check_violation';
      end if;
      return null;
    end
    $$`.execute(database);
  for (const table of ["platform.ledger_transaction", "platform.ledger_posting"]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one connection runs them one after the other
    await sql`
      create constraint trigger ledger_adds_up after insert on ${sql.table(table)}
      deferrable initially deferred
      for each row execute function platform.check_ledger_transaction()`.execute(database);
  }
}

/** Accounts from before this migration get what a new one gets. */
async function openWallets(database: Kysely<unknown>): Promise<void> {
  await sql`
    insert into platform.wallet (account_id, beads, stitches, last_sequence, closed_at)
    select id, case when closed_at is null then 1000 else 0 end, 0,
      case when closed_at is null then 1 else 0 end, closed_at
    from platform.account`.execute(database);
  await sql`
    insert into platform.ledger_transaction (
      id, key, kind, account_id, sequence, reference_type, reference_id, posting_count, created_at
    )
    select uuidv7(), 'account:' || account_id || ':starting-grant', 'starting_grant', account_id, 1,
      'account', account_id, 2, now()
    from platform.wallet where closed_at is null`.execute(database);
  await sql`
    insert into platform.ledger_posting (
      transaction_id, position, side, account_id, currency, amount, balance_after
    )
    select recorded.id, side.position, side.name,
      case side.name when 'player' then recorded.account_id end, 'beads', side.amount,
      case side.name when 'player' then side.amount end
    from platform.ledger_transaction as recorded
    cross join (values (1, 'issuance', -1000), (2, 'player', 1000)) as side (position, name, amount)
  `.execute(database);
}

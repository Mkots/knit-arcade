# Data Model: Wallet

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

All tables are in the schema `platform` and belong to the wallet. Other modules reach them only through the
[functions of the ledger](contracts/ledger.md). Nothing of this feature is in Valkey.

Amounts are `bigint` with a limit of 9 007 199 254 740 991 for balances, which is the largest whole number that JavaScript holds exactly. The
module turns them into numbers at the edge of the database and fails if one does not fit.

## `wallet`

One row for each account. This is the row that every operation on value locks.

| Column | Type | Rules |
|---|---|---|
| `account_id` | `uuid` | Primary key, foreign key to the account of player identity |
| `beads` | `bigint` | Not null, 0 to 9 007 199 254 740 991 |
| `stitches` | `bigint` | Not null, 0 to 9 007 199 254 740 991 |
| `last_sequence` | `bigint` | Not null, default 0. Number of the latest transaction of this wallet |
| `closed_at` | `timestamptz` | Null while the account exists |

- Check: a closed wallet has 0 beads and 0 stitches.
- States: open → closed. There is no way back.

## `ledger_transaction`

| Column | Type | Rules |
|---|---|---|
| `id` | `uuid` | Primary key, version 7, created by the application |
| `key` | `text` | Not null, **unique**, 1 to 200 characters |
| `kind` | `text` | Not null, one of the [kinds of transactions](spec.md#kinds-of-transactions) |
| `account_id` | `uuid` | Foreign key to `wallet`. Null exactly for `escrow_forfeit` |
| `sequence` | `bigint` | Null exactly if `account_id` is null. Otherwise 1, 2, 3 and so on for each wallet. **Unique** with `account_id` |
| `reference_type` | `text` | Not null: `account`, `day`, `game_session`, `tournament`, `item`, `grant`, `command`, `exchange` |
| `reference_id` | `text` | Not null, 1 to 200 characters. Identifier of the cause in its own module |
| `game_id` | `text` | The game of a reference to a game session, otherwise null |
| `posting_count` | `smallint` | Not null, 2 to 4. How many postings belong to it, so that none can be added later |
| `created_at` | `timestamptz` | Not null. From the clock of the Platform API, read after the wallet is locked |

- Index: the unique key on (`account_id`, `sequence`) also serves the history, read backwards.
- Index on (`reference_type`, `reference_id`), so that an administrator finds the transactions of a session.
- The foreign key leads to `wallet` and not to the account. Otherwise each row would lock the account after the wallet and break the order of locks.

## `ledger_posting`

| Column | Type | Rules |
|---|---|---|
| `transaction_id` | `uuid` | Foreign key to `ledger_transaction` |
| `position` | `smallint` | From 1. Primary key together with `transaction_id` |
| `side` | `text` | Not null: `player`, `issuance`, `sink`, `games`, `escrow` |
| `account_id` | `uuid` | Not null exactly for `player` |
| `tournament_id` | `uuid` | Not null exactly for `escrow` |
| `currency` | `text` | Not null: `beads` or `stitches`. `games` and `escrow` only have beads |
| `amount` | `bigint` | Not null, not 0. Positive increases the side |
| `balance_after` | `bigint` | Not null and at least 0 exactly for `player` |

- Unique: (`transaction_id`, `side`, `currency`). A side appears at most once for each currency.
- Index on (`account_id`, `currency`) where `account_id` is not null, for the daily check.

## `ledger_escrow`

| Column | Type | Rules |
|---|---|---|
| `tournament_id` | `uuid` | Primary key. No foreign key, because the wallet does not depend on tournaments |
| `beads` | `bigint` | Not null, at least 0 |

Created by the first entry. The balances of `issuance`, `sink` and `games` have no row, because every session would lock it. They are computed.

## `wallet_correction`

The person and the reason of an `admin_adjustment`. They are apart from the ledger because a reason is free text and has to be erasable.

| Column | Type | Rules |
|---|---|---|
| `transaction_id` | `uuid` | Primary key, foreign key to `ledger_transaction` |
| `administrator_id` | `uuid` | Not null. Identifier of the administrator in the CMS |
| `reason` | `text` | 10 to 500 characters. Null after the account was deleted |

## `wallet_refill`

| Column | Type | Rules |
|---|---|---|
| `account_id` | `uuid` | Foreign key to `wallet` |
| `day` | `date` | Day in UTC. Primary key together with `account_id` |
| `request_key` | `uuid` | Not null. **Unique** with `account_id` |
| `transaction_id` | `uuid` | Not null, foreign key to `ledger_transaction` |

## `ledger_check`

| Column | Type | Rules |
|---|---|---|
| `day` | `date` | Primary key. The day in UTC of the check |
| `finished_at` | `timestamptz` | Not null |
| `checked_balances` | `integer` | Not null |
| `difference_count` | `integer` | Not null |
| `differences` | `jsonb` | Not null. The first 100: side or account, currency, expected, found |

## Rules That the Database Enforces

- A trigger refuses `update`, `delete` and `truncate` on `ledger_transaction` and `ledger_posting` for every role. In addition, the migration takes these
  rights from the role of the API where that role exists.
- A deferred constraint trigger checks at the commit that the postings of each new transaction add up to 0 for each currency, that their number is `posting_count`, and that those
  of a player belong to the account of the transaction.
- The checks above keep every balance and every escrow at 0 or more, whatever the code does.

## Operation Keys

| Operation | Key | Owner |
|---|---|---|
| Starting balance | `account:<accountId>:starting-grant` | Wallet |
| Bonus for a confirmed address | `account:<accountId>:email-bonus` | Wallet |
| Refill | `refill:<accountId>:<day>` | Wallet |
| Correction | `admin:<key of the command>` | Administrative API |
| Closing | `account:<accountId>:closure` | Wallet |
| Everything else | Chosen by the module that moves the value, starting with the name of its thing, such as `session:<id>:stake` | That module |

## Retention and Deletion

- Transactions and postings are never removed. Look at the size of the table when it reaches 50 million rows.
- `wallet_refill` rows are kept as long as the account, because a repeated request has to return its result at any time.
- `ledger_check` rows are kept for 400 days.
- When an account is deleted, `account_closure` takes both balances to 0, `closed_at` is set, the refills are removed, and the reasons of the corrections are erased. What stays is
  an identifier with amounts, kinds and instants.

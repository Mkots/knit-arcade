# Data Model: Currency Exchange

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

The balances and the transaction belong to the [wallet](../008-wallet/data-model.md). This feature has one table in the schema `platform`, for the daily limit and for repeated requests. Nothing is in Valkey.

## `currency_exchange`

| Column | Type | Rules |
|---|---|---|
| `transaction_id` | `uuid` | Primary key, foreign key to `ledger_transaction` |
| `account_id` | `uuid` | Not null, foreign key to `wallet` |
| `request_key` | `uuid` | Not null. **Unique** with `account_id` |
| `day` | `date` | Not null. Day in UTC of the exchange |
| `stitches` | `integer` | Not null, 100 to 10 000, a multiple of 100. The daily limit is lower. The bound stays, because older exchanges have to fit |
| `beads` | `integer` | Not null, more than 0 |
| `created_at` | `timestamptz` | Not null. The instant from which `day` follows |

- Index on (`account_id`, `day`), for the sum of a day.
- The balances after an exchange are not here. The ledger has them, and `post` returns them for the repeated key.
- A row is written together with its transaction of the kind `exchange` and never changes. There are no states.
- The sum of a day is checked under the lock of the wallet. The database has no constraint over several rows; SC-001 and SC-002 test the rule.

## Transaction of the Ledger

Key `exchange:<accountId>:<requestKey>`, reference `{ "type": "exchange", "id": "<requestKey>" }`. For 300 stitches:

| Side | Currency | Amount |
|---|---|---|
| player | stitches | −300 |
| sink | stitches | 300 |
| issuance | beads | −15 |
| player | beads | 15 |

## Retention and Deletion

Rows are kept as long as the account, because a repeated key has to return its result at any time. The deletion of the account removes them. The ledger keeps its transaction. The export
has the exchanges as transactions of the wallet.

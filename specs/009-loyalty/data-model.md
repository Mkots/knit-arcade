# Data Model: Loyalty

Schema `platform`. All amounts are integers. Balances and postings belong to 008-wallet.

## loyalty_grant

| Column | Type | Rule |
|---|---|---|
| `id` | `uuid` | Primary key, UUID version 7. Cursor of the list |
| `account_id` | `uuid` | Not null |
| `cause` | `text` | `session`, `active_day` or `tournament_entry` |
| `cause_id` | `text` | Identifier of the session, the day as `YYYY-MM-DD`, or the identifier of the entry |
| `reference_id` | `uuid` | Session or tournament that the page links to. For an active day the session that caused it |
| `season_id` | `char(7)` | Season of `decided_at` |
| `decided_at` | `timestamptz` | Instant that decided the factors |
| `base` | `integer` | Above 0. Spend, 50, or the entry |
| `multiplier` | `integer` | 1000 to 1500, the one that was paid with |
| `booster` | `integer` | 1000 or 1500. 1000 unless `cause` is `session` |
| `amount` | `integer` | Above 0, the amount paid at once |
| `provisional` | `boolean` | True until the multiplier is final. Then `multiplier` is 1000 |
| `final_multiplier` | `integer` | Null while provisional and for grants that were final from the start |
| `correction` | `integer` | Null as above, otherwise 0 or more |
| `created_at` | `timestamptz` | Clock of the API |

- Unique: `(account_id, cause, cause_id)`. This is the operation key of the grant.
- Indexes: `(account_id, id desc)` for the list, and `(season_id, account_id) where provisional` for the correction.
- Inputs are never updated. The correction sets only `provisional`, `final_multiplier` and `correction`, once.

**States**: `provisional` → `final`, or `final` from the start. There is no way back.

## loyalty_correction_run

| Column | Type | Rule |
|---|---|---|
| `season_id` | `char(7)` | Primary key. The season whose grants are corrected, the one after the finalized season |
| `finalized_at` | `timestamptz` | From the event |
| `completed_at` | `timestamptz` | Null while grants can be provisional |

## Postings

| Kind | Key | Amount |
|---|---|---|
| `loyalty_session` | `loyalty:session:<gameSessionId>` | `amount` |
| `loyalty_activity` | `loyalty:day:<accountId>:<day>` | `amount` |
| `loyalty_tournament` | `loyalty:entry:<entryId>` | `amount` |
| `loyalty_season_topup` | `loyalty:correction:<grantId>` | `correction`, only above 0 |

All go from issuance to the player, in stitches, with the grant as reference.

## Retention and deletion

Grants are kept as long as the account. The export contains every column except `account_id`. The deletion of an account removes its grants in the transaction of 003. The postings stay in the
ledger under the opaque identifier, as 008 defines. Runs have no data of a player and stay.

# Data Model: Daily Rewards

All tables are in the schema `platform`. Instants are `timestamptz` with milliseconds, days are `date` in UTC. Nothing of this feature is in Valkey.

## reward_grant

One granted bundle. Written once, never updated.

| Column | Type | Rule |
|---|---|---|
| `id` | `uuid` | Unique, version 7. The reference of the entries in the ledger |
| `account_id` | `uuid` | Account of the player, not null |
| `source` | `text` | `calendar`, `quest`, `achievement` or `level` (check) |
| `source_key` | `text` | 1 to 120 characters. The operation key of the caller |
| `beads` | `integer` | 0 or more. Above 0 only for `level` (check) |
| `stitches` | `integer` | 0 or more |
| `boosters` | `text[]` | Kinds in the order of the bundle, each `xp` or `loyalty` |
| `items` | `jsonb` | One entry for each item: `itemId`, `outcome` (`granted` or `compensated`), `stitches` of the compensation. Not empty only for `level` (check) |
| `occurred_at` | `timestamptz` | Instant of the cause, from the caller |
| `granted_at` | `timestamptz` | Instant of the grant |

Primary key: `(account_id, source, source_key)`. A check demands that at least one of the four parts is not empty.

The key of the calendar is `calendar:<YYYY-MM-DD>`, for a claim and for a buy-back alike. The other sources define their keys themselves.

## booster

One interval of 24 hours. Written once, never updated.

| Column | Type | Rule |
|---|---|---|
| `id` | `uuid` | Primary key, version 7 |
| `account_id` | `uuid` | Not null |
| `kind` | `text` | `xp` or `loyalty` (check) |
| `starts_at` | `timestamptz` | Included |
| `ends_at` | `timestamptz` | Excluded. Check: `starts_at + interval '24 hours'` |
| `grant_id` | `uuid` | References `reward_grant.id` |

Unique: `(account_id, kind, starts_at)`. Index: `(account_id, kind, ends_at)`. The strength of 1500 permille is code and no column, because no other one exists.
Active, waiting and ended follow from the instant that is asked for. There is no job and no state to change.

## calendar_day

That a player received the reward of a day.

| Column | Type | Rule |
|---|---|---|
| `account_id` | `uuid` | Primary key together with `day` |
| `day` | `date` | |
| `way` | `text` | `claimed` or `bought_back` (check) |
| `price` | `integer` | Stitches. Null for `claimed`, above 0 for `bought_back` (check) |
| `operation_key` | `uuid` | The `Idempotency-Key` of the request. Unique together with `account_id` |
| `received_at` | `timestamptz` | |
| `grant_id` | `uuid` | Unique, references `reward_grant.id` |

## State of a day

Derived for the player at an instant. The first line that matches decides.

| Condition | State |
|---|---|
| A record with `claimed` or `bought_back` | `claimed`, `bought_back` |
| Before the day of the registration | `before_registration` |
| Equal to the current day | `available` |
| Before the current day | `missed`, with a price |
| After the current day | `upcoming` |

`available` becomes `claimed`, or `missed` at the end of the day. `missed` becomes `bought_back`, or stays until the month ends. There is no way back.

## calendar_theme

The definition in force for a month.

| Column | Type | Rule |
|---|---|---|
| `id` | `uuid` | Primary key, the identifier of the document in the CMS |
| `month` | `text` | `YYYY-MM`, unique |
| `version` | `integer` | Above 0, only rises |
| `document` | `jsonb` | As in the [definition](contracts/calendar-definition.md). The order of versions is checked by 023 before |
| `accepted_at` | `timestamptz` | |

## Retention and deletion

| Data | Kept | Deletion of the account | Export |
|---|---|---|---|
| `calendar_day` | As long as the account | Removed first | Day, way, price, instant |
| `booster` | As long as the account, because a settlement asks for past instants | Removed second | Kind, start, end |
| `reward_grant` | As long as the account, because its key prevents a second grant | Removed last | Source, content, instants |
| `calendar_theme` | Without an end | Has no data of players | Not contained |

The entries in the ledger stay, as the wallet defines. After the deletion the keys are gone, so the state `closed` of the account prevents a late grant.

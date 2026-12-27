# Data Model: Player Profile

All tables are in the schema `platform`. The module `player-profile` alone reads and writes them. Identifiers of other modules have no foreign key, because their tables belong to
others. The [deletion of an account](#deletion-and-export) keeps them consistent.

## player_profile

One row for each open account, created with it. The migration creates it for accounts from before.

| Column | Type | Rule |
|---|---|---|
| `account_id` | `uuid` | Primary key |
| `avatar_item_id` | `uuid` | Not null. Owned item or starter item of type avatar |
| `frame_item_id` | `uuid` | Not null. The same for a frame |
| `background_item_id` | `uuid` | Not null. The same for a background |
| `updated_at` | `timestamptz` | Not null |

The type and the ownership are checked by the operation, not by a constraint. Ownership never ends before the account does, so a stored appearance stays valid.

## player_game_statistics

| Column | Type | Rule |
|---|---|---|
| `account_id` | `uuid` | References `player_profile`, on delete cascade |
| `game_id` | `text` | Slug of the catalog |
| `sessions` | `integer` | `> 0` |
| `best_score` | `integer` | `>= 0` |
| `best_performance` | `integer` | From 0 to 1000 |

Primary key `(account_id, game_id)`. Derived. The truth are the settled sessions of game-sessions.

## player_counted_session

Which sessions are part of the statistics. It makes a repeated event and a rebuild harmless.

| Column | Type | Rule |
|---|---|---|
| `game_session_id` | `uuid` | Primary key |
| `account_id` | `uuid` | References `player_profile`, on delete cascade. Index |

About 100 bytes for each session with its indexes, so 100 MB for a million sessions. It is not pruned.

## player_tournament_result

| Column | Type | Rule |
|---|---|---|
| `account_id` | `uuid` | References `player_profile`, on delete cascade |
| `tournament_id` | `uuid` | |
| `name` | `jsonb` | From the event, a text for each language |
| `game_ids` | `text[]` | 1 to 3 |
| `place` | `integer` | `>= 1` and `<= participants` |
| `participants` | `integer` | `>= 1`. Ranked participants only |
| `ended_at` | `timestamptz` | End of the window, excluded |

Primary key `(account_id, tournament_id)`. Index `(account_id, ended_at desc, tournament_id)`. Older rows than the 50th are kept for the export and not shown.

## Rules

- **Day of a tournament**: the UTC day of `ended_at` minus one millisecond.
- **Transitions**: a profile is created, changed any number of times, and removed with the account. Statistics only rise. A tournament result never changes.
- **Retention**: as long as the account.

## Deletion and export

The deletion removes the row of `player_profile`, and the cascade removes the rest, all in the transaction of the account. The export has the appearance with names of the items, the statistics, and all
tournament results. It does not have `player_counted_session`, which the export of the sessions contains already.

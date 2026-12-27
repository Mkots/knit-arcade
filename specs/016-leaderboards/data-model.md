# Data Model: Leaderboards

The XP belongs to [progression](../011-progression/data-model.md), the final results to seasons. This feature stores two tables and a copy in Valkey.

## `platform.game_best_score`

One row for each player with a score in a game and a season.

| Column | Type | Rule |
|---|---|---|
| `season_id` | text | `^\d{4}-(0[1-9]\|1[0-2])$`, season of the charge. Part of the primary key |
| `game_id` | text | Slug of the catalog. Part of the primary key |
| `account_id` | uuid | References `account`. Part of the primary key |
| `score` | integer | At least 1 |
| `settled_at` | timestamptz(3) | Settlement of the session with this score |
| `game_session_id` | uuid | The session with this score |

- Primary key `(season_id, game_id, account_id)`.
- Index `(season_id, game_id, score desc, settled_at, account_id)` in the order of the ranking.
- Written only by inserting, or by replacing with a better score: higher, or equal and settled earlier. A repeated event changes nothing. No operation key is needed, because nothing is added up.
- Rows of a season are removed when it is final.
- The role of the API may read, insert, update and delete.

## `platform.game_ranking_fill`

One row for each season whose earlier sessions were taken over completely.

| Column | Type | Rule |
|---|---|---|
| `season_id` | text | Primary key, same form as above |
| `completed_at` | timestamptz(3) | Instant after the last page |

- Written once, after the last page of the first fill. While the row of the running season is missing, the fill is not complete and is repeated from the start.
- Best scores alone never show that a fill is complete, because an event may write one before.
- Removed together with the best scores of the season. It contains nothing about a player.
- The role of the API may read, insert and delete.

## Season ranking in Valkey

| Key | Type | Content | Lifetime |
|---|---|---|---|
| `rank:season:<season>:<generation>:order` | sorted set | Score `−xp`, member `<xp_reached_at in ms, 13 digits>:<account>` | 40 days, or until the next generation or the final season |
| `rank:season:<season>:<generation>:members` | hash | Account → member | the same |
| `rank:season:<season>:<generation>:meta` | hash | `count`, the number of players. Created with 0 by the start of a rebuild, and by nothing else | the same |

Rough size, computed and not measured: 10 000 players with about 200 bytes in each of two keys are 4 MB for each season and generation, at most 16 MB with two seasons that are both being rebuilt.

**After a loss**: rebuilt from `season_progress`. No player loses anything, and nothing is granted from here.

States of a stored ranking: `missing` → `building` → `current` → `incomplete` → `building`. After an hour, another one is built beside the current one. Only `current` is read. A generation without `meta`, or with a `count` that differs from the size of one of the other two
keys, is `incomplete`: it takes no further entry, cannot become `current`, and is replaced by a rebuild. With `count` 0 the other two keys do not exist.

## Entry of a finished season

Not stored. It is joined from the results of seasons and the public players:

| Result of the place | Public player | Entry |
|---|---|---|
| Exists | Exists | Place, nickname, appearance, level, XP |
| Exists | Missing, because the player is blocked | Place only |
| Missing, but a later place exists | | Place only |

A deleted account behind the last place that is left cannot be noticed. The list then ends earlier.

## Export and deletion

- The export contains the rows of `game_best_score` of the account, without the identifier of the session.
- The deletion removes them in its transaction. `account.closed` then removes the account from Valkey within the time of FR-004.
- An event that arrives later, and the first fill, find the account as `closed` through `lockAccount` and write nothing.

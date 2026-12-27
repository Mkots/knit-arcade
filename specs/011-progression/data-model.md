# Data Model: XP and levels of a season with their rewards

Schema `platform`. All instants are `timestamptz(3)`. Identifiers of seasons are `YYYY-MM`. Only the module `progression` reads and writes these tables.

## `season_progress`

One row for each player with XP in a season.

| Column | Type | Rule |
|---|---|---|
| `account_id` | uuid | References `account`, part of the primary key |
| `season_id` | text | `^\d{4}-(0[1-9]\|1[0-2])$`, part of the primary key |
| `xp` | integer | At least 1. Sum of `xp` of all awards of this player and season |
| `xp_reached_at` | timestamptz(3) | Clock of the platform when the award that led to this XP was stored |

- Primary key `(account_id, season_id)`.
- Index `(season_id, xp desc, xp_reached_at, account_id)` for the order of the ranking and for the closing.
- No row means level 1 and 0 XP. The XP only rises.

## `xp_award`

One row for each source that counted. Never updated.

| Column | Type | Rule |
|---|---|---|
| `account_id` | uuid | References `account`, part of the primary key |
| `source` | text | `session`, `active_day`, `quest`, `achievement_tier`, `tournament_participation` or `tournament_place`. Part of the primary key |
| `source_id` | text | 1 to 200 characters, see the [plan](plan.md#entrance-awardxp). Part of the primary key |
| `season_id` | text | Season of `occurred_at` |
| `base_xp` | integer | At least 1 |
| `booster_permille` | integer | 1000, or that of the booster for `session` |
| `xp` | integer | `floor(base_xp × booster_permille / 1000)`, as a check |
| `season_xp` | integer | Sum of the season after this award, so that a repetition can answer as the first time |
| `occurred_at` | timestamptz(3) | Instant of the cause |
| `awarded_at` | timestamptz(3) | Clock of the platform |

- Primary key `(account_id, source, source_id)`. This is the operation key.
- Index `(account_id, season_id)` for the sums.

## `level_reward`

| Column | Type | Rule |
|---|---|---|
| `account_id`, `season_id`, `level` | uuid, text, smallint | Primary key. Level from 2 to 60 |
| `award_source`, `award_source_id` | text | The award that reached the level. References `xp_award` with `account_id` |
| `item_id` | uuid, null | Item of the track. Set exactly if the level is divisible by 5, as a check |
| `item_compensated` | boolean | The player owned the item, and got the compensation of the shop, as `grantBundle` answered |
| `granted_at` | timestamptz(3) | |

The operation key of the bundle is `level:<season>:<level>`, unique for each account in 014.

## `level_track`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key. Document in the CMS |
| `version` | integer | Rises with each accepted change |
| `title` | text | 1 to 80 characters, only for administrators |
| `items` | jsonb | 12 pairs of level and item, checked with the schema of the [definition](contracts/level-track.md) |
| `accepted_at` | timestamptz(3) | Clock of the platform. Who accepted it is in the audit of 023 |

Only the latest accepted version is kept here. The history of the documents is in the CMS, and the audit of commands in 023.

## State of a level for a player in a season

`ahead` → `received`. There is no way back, and no state between, because the reward is granted with the award.

A track is `accepted` → `in use`, 60 seconds before the start of the first season that names it. From then on it does not change.

## Events

Envelope and delivery belong to the [domain events of 007](../007-game-sessions/contracts/domain-events.md). Both have version 1, the account, and as `occurredAt` the instant of the cause.

| Event | Payload |
|---|---|
| `xp.awarded` | `seasonId`, `source`, `sourceId`, `xp`, `seasonXp` |
| `level.reached` | `seasonId`, `level`, and `source` and `sourceId` of the award that reached it. One event for each level, in rising order |

`seasonXp` is the sum after this award. A consumer that gets events late must not write it over a newer value, and reads the present one with `seasonXp(tx, …)`.

## Rights, retention and deletion

- The code of the API updates only `season_progress` and `level_track`. The platform has no database role for each table yet, so nothing else enforces it.
- Awards and rewards stay as long as the account, because they explain levels and keep repetitions harmless.
- The export contains `season_progress` with the level, all awards and all level rewards.
- The deletion of an account removes its rows in `level_reward`, `xp_award` and `season_progress`, in this order. The ledger keeps its postings. Tracks have no personal data.

# Data Model: Seasons

Schema `platform`. Identifiers of seasons sort in their order as text.

## season

| Column | Type | Rule |
|---|---|---|
| `id` | `char(7)` | Primary key, `YYYY-MM`, month 01 to 12 |
| `starts_at` | `timestamptz` | Unique. First instant |
| `ends_at` | `timestamptz` | First instant of the next month, excluded |
| `finalized_at` | `timestamptz` | Null until the results are final. Never before `ends_at` |
| `waiting_for` | `text` | Null, `sessions`, `tournaments`, `events` or `closing` |
| `alarmed_at` | `timestamptz` | Instant of the last alarm |

**States**, derived and not stored: `upcoming` before `starts_at`, `running` until `ends_at`, `closing` until `finalized_at` is set, then `finalized`. No state is ever left backwards. A season is only finalized after the one before it.

## season_definition

| Column | Type | Rule |
|---|---|---|
| `season_id` | `char(7)` | Primary key, references `season` |
| `document_id` | `uuid` | Unique. The document in the CMS |
| `version` | `integer` | Above 0, only rises |
| `name` | `jsonb` | Text for each language, English is required |
| `description` | `jsonb` | As `name`, or null |
| `theme` | `text` | `classic`, `spring`, `summer`, `autumn` or `winter` |
| `level_track_id` | `uuid` | Null means the default track |
| `accepted_at` | `timestamptz` | Clock of the API |

The complete document, the administrator and the check of repeated versions belong to 023-content-management.

## season_result

| Column | Type | Rule |
|---|---|---|
| `season_id` | `char(7)` | References `season` |
| `account_id` | `uuid` | |
| `level` | `smallint` | 1 to 60 |
| `xp` | `integer` | At least 1 |
| `place` | `integer` | At least 1. Null for an account that was blocked at the closing |

- Primary key: `(season_id, account_id)`. Unique: `(season_id, place)`.
- Index: `(account_id, season_id desc)` for the past seasons of a player.
- A trigger refuses every update, and an insert for a finalized season.

## Loyalty multiplier

Not stored. `multiplierOfLevel(level) = 1000 + 10 × (min(level, 51) − 1)` with the level of the result of the season before.

## Event

`season.finalized`, version 1. `accountId` is null and `occurredAt` the last millisecond of the season. Payload: `seasonId`, `nextSeasonId`, `finalizedAt`, `participants`, the number of results.
The envelope and the delivery are in the [contract of 007](../007-game-sessions/contracts/domain-events.md).

## Retention and deletion

Seasons, definitions and results are kept without an end. The export of an account has season, level, XP, place and the multiplier that followed. The deletion of an account removes its results in the transaction of 003, and the places
of the others do not change.

# Data Model: Achievements

All tables are in the schema `platform` and belong to the module `achievements`. Instants are `timestamptz` with milliseconds in UTC.

## achievement_definition

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key. The identifier of the document |
| `version` | integer | At least 1, only rises |
| `metric` | text | One of the seven metrics |
| `game_id` | text, null | Only with `settled_sessions` and `best_performance` |
| `minimum_performance` | integer, null | 1 to 1000, only with `distinct_games` |
| `period` | text | `permanent`, `season` or `window` |
| `starts_at`, `ends_at` | timestamptz, null | Both set exactly for a window, `starts_at < ends_at` |
| `bronze`, `silver`, `gold` | integer | `1 <= bronze`, `bronze < silver`, `silver < gold`, `gold <= 100000` |
| `title`, `description` | jsonb | Text for each language, `en` always |
| `picture` | jsonb, null | Picture in the shared form of the publications |
| `sort_order` | integer | Default 0 |
| `counts_from` | timestamptz | Instant of the first acceptance. Never changes |
| `withdrawn_at` | timestamptz, null | Never cleared |
| `updated_at` | timestamptz | Instant of the last accepted version |

States: accepted → withdrawn. There is no way back. Rows are never deleted, because tiers refer to them.

## achievement_progress

| Column | Type | Rule |
|---|---|---|
| `account_id` | uuid | Refers to the account |
| `achievement_id` | uuid | Refers to the definition |
| `period_key` | text | `permanent`, `window`, or the season such as `2027-01` |
| `value` | integer | At least 0, never falls |

Primary key: (`account_id`, `achievement_id`, `period_key`). A missing row means 0.

## achievement_mark

What was already counted for `distinct_games` (the game) and `active_days` (the day).

| Column | Type | Rule |
|---|---|---|
| `account_id`, `achievement_id`, `period_key` | as above | |
| `mark` | text | Identifier of a game or `YYYY-MM-DD` |

Primary key: all four columns.

## achievement_tier

| Column | Type | Rule |
|---|---|---|
| `account_id`, `achievement_id`, `period_key` | as above | |
| `tier` | text | `bronze`, `silver` or `gold` |
| `unlocked_at` | timestamptz | Instant of the cause |
| `game_session_id` | uuid, null | The settled session of this account whose charge is the instant of the cause. This holds for a session itself and for every level that its XP led to, also through its active day or another tier. Null for a tournament and what follows from it |

Primary key: (`account_id`, `achievement_id`, `period_key`, `tier`). Index: (`account_id`, `game_session_id`) for the news.

The keys of the rewards are `<achievement_id>:<period_key>:<tier>` with the account, once for the source `achievement` of the bundles and once for `achievement_tier` of the XP.

## Reading the history of an ended period

A season has no row of its own. A seasonal achievement is shown for each `period_key` with a tier. A window is shown as ended for 30 days after `ends_at`, or always with a tier.

## Retention

- An hourly job of the Platform API removes values and marks of a season or window that ended more than 62 days ago, in groups of 1000 rows. It removes nothing
  while `hasPendingEvents` of the outbox says that an event with a cause from before that is waiting, because such an event still needs the value.
- The list then shows the threshold of the highest unlocked tier as the value of such a period.
- Tiers stay as long as the account.

## Export and deletion of an account

The participant exports values and tiers with the English title of the achievement, and deletes the rows of the account in all three tables. The definitions have no data of players. A later event
finds a deleted account and ends without an effect.

## Definition document

The kind `achievement` of the [definitions](../../docs/design/foundations.md#definitions-from-the-cms). Unknown fields are refused.

| Field | Type | Rule |
|---|---|---|
| `title`, `description` | text for each language | `en` needed. 1 to 60 and 1 to 200 characters |
| `picture` | picture or null | The [shared form](../023-content-management/contracts/publications.md#shared-fields-of-documents) |
| `sortOrder` | integer | 0 to 1000 |
| `metric` | text | Closed list |
| `gameId` | text or null | An accepted game |
| `minimumPerformance` | integer or null | 1 to 1000 |
| `period` | object | `{ "kind": "permanent" }`, `{ "kind": "season" }`, or `{ "kind": "window", "startsOn": "2027-01-10", "endsOn": "2027-01-17" }`. The window ends at the start of `endsOn` |
| `thresholds` | object | `bronze`, `silver`, `gold` as whole numbers |

A document of `null` withdraws the achievement for good. A first version cannot be `null`.

Reasons of a refusal use the [shared codes](../023-content-management/contracts/publications.md#reasons-of-a-refusal): `out_of_range` for thresholds and numbers, `unknown_reference` for a game,
`not_changeable` for fixed rules and after a withdrawal, `limit_reached` with the field `period` for the number of achievements. Two codes are added: `not_allowed_for_metric` for a limit that the metric does not have, and `window_started`.

An example that is accepted before 10 January 2027:

```json
{
  "title": { "en": "Winter Sprint" },
  "description": { "en": "Finish sessions between 10 and 16 January." },
  "picture": null,
  "sortOrder": 50,
  "metric": "settled_sessions",
  "gameId": null,
  "minimumPerformance": null,
  "period": { "kind": "window", "startsOn": "2027-01-10", "endsOn": "2027-01-17" },
  "thresholds": { "bronze": 5, "silver": 15, "gold": 30 }
}
```

With `"silver": 5` the answer is refused with `{ "field": "thresholds.silver", "code": "out_of_range" }` and a message.

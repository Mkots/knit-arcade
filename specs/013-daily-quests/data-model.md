# Data Model: Daily Quests

All tables are in the schema `platform` and belong to the module `daily-quests`. Instants are `timestamptz` with milliseconds in UTC.

## quest_day

| Column | Type | Rule |
|---|---|---|
| `account_id` | uuid | Refers to the account |
| `day` | date | Day in UTC |
| `created_at` | timestamptz | |
| `replacement_key` | uuid, null | The `Idempotency-Key` of the replacement. Set means used |
| `replaced_quest_id`, `new_quest_id` | uuid, null | Set together with the key |

Primary key: (`account_id`, `day`). A check demands that the last three columns are all set or all null.

## quest

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key, version 7 |
| `account_id`, `day` | uuid, date | Refer to `quest_day` |
| `difficulty` | text | `easy`, `medium` or `hard` |
| `kind` | text | One of the six kinds |
| `game_id` | text, null | Set exactly for `favourite_game`, `rare_game`, and `reach_performance` outside of the fixed trio |
| `target` | integer | At least 1 |
| `reason` | text | `usual_day`, `usual_result`, `favourite_game`, `rarely_played`, `variety` or `first_steps` |
| `progress` | integer | 0 to `target` |
| `state` | text | `open`, `completed`, `replaced` or `exchanged` |
| `counts_from` | timestamptz | Sessions charged earlier do not count |
| `completed_at` | timestamptz, null | Charge of the completing session. Set exactly in the state `completed` |
| `completed_by` | uuid, null | The completing session. Set exactly in the state `completed` |

Unique: (`account_id`, `day`, `difficulty`) where `state` is `open` or `completed`. Index: (`account_id`, `completed_by`) for the news.

The key of the reward is the `id`, once for the source `quest` of the bundles and once for that of the XP.

### States

```mermaid
stateDiagram-v2
  [*] --> open
  open --> completed: target reached
  open --> replaced: replacement of the player
  open --> exchanged: game no longer offered
```

Expired is no stored state: an open quest whose day is over. It can still become completed by a session that was charged on its day. No state is left again.

### Reasons

| Kind | Reason |
|---|---|
| `play_sessions`, `total_performance` | `usual_day` |
| `reach_performance` | `usual_result` |
| `favourite_game` | `favourite_game` |
| `rare_game` | `rarely_played` |
| `different_games` | `variety` |
| all quests of the fixed trio | `first_steps` |

## quest_template

| Column | Type | Rule |
|---|---|---|
| `kind` | text | Primary key |
| `id` | uuid | Unique. The identifier of the document |
| `version` | integer | At least 1, only rises |
| `enabled` | boolean | |
| `text` | jsonb | Text for each language, `en` always |
| `updated_at` | timestamptz | |

The first start of the Platform API fills all six rows from the shipped definitions. A kind without a row counts as switched on and has its built-in text.

## Retention

Once an hour the Platform API removes days older than 35 days with their quests, in groups of 1000 rows. It removes nothing while
`hasPendingEvents` of the outbox says that an event from before the end of the newest of these days is waiting. Otherwise such an event would create its day again, with new quests and new keys for their rewards. The entries in the ledger and the XP stay with their owners.

## Export and deletion of an account

The participant exports the stored days with their quests, and deletes both. Templates have no data of players. A later event finds a deleted account and ends without an effect.

## Definition document

The kind `quest-template` of the [definitions](../../docs/design/foundations.md#definitions-from-the-cms), one document for each kind of quest. Unknown fields are refused.

| Field | Type | Rule |
|---|---|---|
| `kind` | text | One of the six kinds. Never changes in later versions |
| `enabled` | boolean | A kind without a row counts as on. At least three of `play_sessions`, `total_performance`, `reach_performance`, `favourite_game` stay on |
| `text` | text for each language | `en` needed. 1 to 120 characters. `{target}` exactly once. `{game}` exactly once for `reach_performance`, `favourite_game` and `rare_game`, and never for the others. No other placeholder |

Quests of the fixed trio always use built-in texts, because the performance in one session names no game there.

A template cannot be withdrawn, only switched off. Reasons of a refusal use the [shared codes](../023-content-management/contracts/publications.md#reasons-of-a-refusal): `not_changeable` for another kind, `not_unique` for a
second document of a kind, `withdrawal_not_possible`. Three codes are added: `placeholder_missing`, `placeholder_unknown`, also for one that is there twice, and `too_few_kinds`.

```json
{ "kind": "favourite_game", "enabled": true, "text": { "en": "Play your favourite {game}, {target} times" } }
```

Without `{game}` in the text, the answer is refused with `{ "field": "text.en", "code": "placeholder_missing" }`.

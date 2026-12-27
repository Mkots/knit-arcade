# Data Model: Tournaments

Schema `platform`. Owner of all tables: the module `tournaments`. Instants are `timestamptz(3)`, amounts are integers.

## `tournament`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key. Equal to the identifier of the document in the CMS |
| `definition` | jsonb | The accepted document, with name, description and picture |
| `kind` | text | `daily`, `weekly`, `free` |
| `entry_beads` | integer | 50, 100 or 200 |
| `starts_at`, `ends_at` | timestamptz | `ends_at > starts_at` |
| `state` | text | `open`, `closing`, `finalized`, `cancelled` |
| `cancel_reason` | text, null | `too_few_participants`, `administrator`. Not null exactly in `cancelled` |
| `closed_at` | timestamptz, null | Instant of `finalized` or `cancelled` |
| `accepted_at` | timestamptz | First acceptance |

Index: `(state, ends_at)`, `(state, starts_at)`.

## `tournament_game`

`tournament_id`, `game_id` (text), `position` (1 to 3). Primary key `(tournament_id, game_id)`, unique `(tournament_id, position)`. Index `(game_id)`.

## `tournament_entry`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid version 7 | Primary key |
| `tournament_id` | uuid | Refers to `tournament` |
| `account_id` | uuid | Unique with `tournament_id` |
| `paid_beads` | integer | > 0. The entry of the tournament at that time |
| `entered_at` | timestamptz | From the clock of the platform |
| `operation_key` | uuid | The `Idempotency-Key`. Unique with `account_id` |

Rows are never changed or removed. Whether an entry was returned follows from the state of the tournament.

## `tournament_attempt`

| Column | Type | Rule |
|---|---|---|
| `game_session_id` | uuid | Primary key, so a session counts once |
| `tournament_id`, `account_id` | uuid | Refer together to `tournament_entry` |
| `game_id` | text | Refers with `tournament_id` to `tournament_game` |
| `charged_at` | timestamptz | From the session |
| `performance` | integer | 0 to 1000 |

Index `(tournament_id, account_id)` with `performance` and `charged_at`. Rows are only added. A refunded or cancelled session never has one.

## `tournament_result`

| Column | Type | Rule |
|---|---|---|
| `tournament_id`, `account_id` | uuid | Primary key, refers to `tournament_entry` |
| `place` | integer | > 0, unique with `tournament_id` |
| `score`, `attempts` | integer | `score >= 0`, `attempts > 0` |
| `prize_beads` | integer | > 0 for the places 1 to 3, otherwise 0 |

Rows are only added, by the finalization. The database role of the application may neither update nor delete them.

## Definition, kind `tournament`

The document that the CMS publishes, as an entry of `DefinitionKind` in [publications](../023-content-management/contracts/publications.md). `023-content-management` checks versions,
repetitions and rights before. The schema is in `packages/contracts` and refuses unknown fields.

| Field | Rule |
|---|---|
| `name` | Text for each language, English is required. 1 to 40 characters, so that the title of the page fits the limit of `024-lobby-content` |
| `description` | Optional text for each language, at most 1000 characters |
| `picture` | Optional picture in the [shared form](../023-content-management/contracts/publications.md#shared-fields-of-documents), with `path`, `width`, `height`, `type`, `bytes` and `alt`, at most 300 000 bytes |
| `kind` | `daily`, `weekly`, `free` |
| `gameIds` | 1 to 3 different identifiers from `publishedGames` |
| `startsAt`, `endsAt` | `daily`: 00:00 UTC to 00:00 UTC of the next day. `weekly`: Monday 00:00 UTC to the next Monday. `free`: 3600 seconds to 14 × 86 400 seconds |
| `entryBeads` | 50, 100, 200 |

Reasons of a refusal, each with its field:

`field` follows the [shared rules](../../docs/design/contracts.md#shared-rules), such as `gameIds.1`.

| Code | When |
|---|---|
| Codes of the schema, such as `required`, `unknown_field`, `out_of_range`, `not_in_list` | The document itself is wrong. All are reported together |
| `duplicate_game` | A game is named twice |
| `wrong_length` | The window does not fit the kind |
| `unknown_reference` | A game is not published. Checked for the first version, and for one with other games |
| `starts_in_the_past` | The window begins now or earlier. Checked for the first version, and for one with another window |
| `not_changeable` | Another rule after the first entry, or any change of a cancelled tournament |
| `withdrawal_not_possible` | A tournament is cancelled, never withdrawn |

## States

| Shown | Stored | Condition |
|---|---|---|
| scheduled | `open` | now < `starts_at` |
| running | `open` | `starts_at` ≤ now < `ends_at` |
| closing | `open`, `closing` | now ≥ `ends_at` |
| finalized | `finalized` | |
| cancelled | `cancelled` | |

```mermaid
stateDiagram-v2
  [*] --> open: definition accepted
  open --> closing: end reached
  open --> cancelled: administrator, entries returned
  closing --> cancelled: administrator, entries returned
  closing --> finalized: nothing open, 3 or more ranked
  closing --> cancelled: nothing open, fewer than 3 ranked
```

## Order of places

`score` descending, `attempts` ascending, latest `charged_at` ascending, `entered_at` ascending, `tournament_entry.id` ascending. The last one only decides if two entries
have the same millisecond, and follows the order in which they were made.

## Movements in the ledger

Each is one `post()` of `008-wallet` with one player. The account of the pool is `escrow:tournament:<id>`.

| Kind | Key | From → to |
|---|---|---|
| `tournament_entry` | `tournament:<id>:entry:<accountId>` | Player → pool |
| `tournament_prize` | `tournament:<id>:prize:<place>` | Pool → player |
| `tournament_refund` | `tournament:<id>:refund:<entryId>` | Pool → player |
| `escrow_forfeit` | `tournament:<id>:refund:<entryId>` | Pool → sink, for a deleted account |

Refund and forfeit share a key, so an entry can only leave the pool once.

## Event `tournament.finalized`, version 1

Written once by the finalization, never for a cancelled tournament. Envelope from `007-game-sessions`: `accountId` is null, and `occurredAt` is the last millisecond before `endsAt`.

| Field of the payload | Rule |
|---|---|
| `tournamentId`, `name`, `games` | As in the definition. `games` is a list of identifiers |
| `endedAt` | `endsAt` |
| `participants` | Number of ranked participants |
| `ranked` | `{ accountId, place, score }`, ordered by the place. Everybody with a place |
| `entries` | `{ accountId, entryId, amount }`, everybody who paid, also without a place |

`004-player-profile` uses `ranked` for the history, `011-progression` for XP, `012-achievements` both, and `009-loyalty` uses `entries` for stitches.

## Copy in Valkey

`tournament:standings:<id>`: the complete provisional order without blocked and deleted accounts, as JSON with account identifiers. It expires after 3 seconds. It is
never read by the closing.

## Retention, export and deletion

- Everything is kept. A tournament explains movements in the ledger, which are kept as well.
- **Export** (FR-021): entries with tournament, price and instant, attempts, places and prizes of the account.
- **Deletion** (FR-021): never refused by this module. Rows stay under the identifier, which leads to no person. They have no other personal data. The page shows "Former player".

# Data Model: Game Sessions

All tables are in the schema `platform`. Identifiers are UUID version 7 from the Platform API, instants are `timestamptz(3)`, amounts are `integer` in beads.

## game_session

One row for each paid session. Demo sessions have none.

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `account_id` | uuid | Not null. Opaque, without a foreign key into the module of 003 |
| `start_key` | uuid | Not null. `Idempotency-Key` of the start |
| `requested` | jsonb | Not null. The body of the start after validation, compared when the key is repeated |
| `game_id` | text | Not null |
| `definition_version` | integer | Not null. Accepted version of the catalog at the charge |
| `module_id`, `module_major` | text, integer | Not null. Copied from the definition |
| `max_score`, `min_duration_seconds` | integer | Not null. Limits of results, copied from the definition |
| `tournament_id` | uuid | Null without a tournament |
| `extra_attempt_of` | uuid | Null, or a session of the same account |
| `stake` | integer | Not null, one of 10, 20, 50, 100 |
| `state` | text | Not null, one of `charged`, `active`, `awaiting_continue`, `settled`, `refunded` |
| `charged_at` | timestamptz | Not null |
| `started_at`, `instance_id`, `module_version` | timestamptz, uuid, text | All null while `charged`, otherwise all set, unless a `charged` session was refunded |
| `lease_until` | timestamptz | Set with the start. Never later than `charged_at` + 900 seconds |
| `lease_sequence` | integer | Not null, 0 at first |
| `offer_number`, `offer_until` | smallint, timestamptz | Both set in `awaiting_continue`, and in `active` while the continue of this offer is bought and not applied. Otherwise both null |
| `ended_at` | timestamptz | Set when `settled` or `refunded` |
| `result_id`, `result_digest` | uuid, bytea | Set when `settled`. The digest is SHA-256 of the validated report |
| `outcome`, `score`, `performance`, `continues_applied`, `duration_ms`, `metrics` | text, integer, integer, smallint, integer, jsonb | Set when `settled`. `performance` from 0 to 1000 |
| `spend`, `payout` | integer | Set when `settled`, at least 0 |
| `effects` | jsonb | Set when `settled`. What the participants returned for the display. No calculation reads it |
| `refund_reason`, `refund_amount` | text, integer | Set when `refunded` |
| `cancel_key` | uuid | Key of a cancellation by the player |

**Constraints**

- `unique (account_id, start_key)`.
- `unique (account_id) where state in ('charged', 'active', 'awaiting_continue')`: one open paid session.
- A check for each group of columns that belongs to a state, so that no half-finished row can exist.

**Indexes**

- `(charged_at) where state in (open)`: capacity, expiry, and `hasOpenSessions` with `chargedBefore`.
- `(tournament_id) where state in (open)`: closing of tournaments.
- `(account_id, charged_at desc, id desc)`: history, `sessionsForAdmin`, and starts within the last 60 seconds.
- `(charged_at, id) where state = 'settled'`: `settledSessions`.
- `(account_id) where state = 'settled'`: `settledSessionCount`.

### State transitions

| From | To | Cause | Guard |
|---|---|---|---|
| none | `charged` | Start | All conditions and limits, stake posted |
| `charged` | `active` | Report of the start | Row lock, first instance |
| `active` | `awaiting_continue` | Lease with an offer | Number = applied continues + 1, at most 2, at most 780 seconds after the charge, and no continue with this number was bought. Otherwise the state stays `active` |
| `awaiting_continue` | `active` | Continue bought. Number and end of the offer stay until it is applied | Before `offer_until` |
| `awaiting_continue` | `active` | A lease with the phase `running`, without a purchase. The offer is cleared | |
| `active`, `awaiting_continue` | `settled` | Accepted result | Instance, limits |
| `charged` | `refunded` | Cancelled, or 120 seconds passed | |
| `active`, `awaiting_continue` | `refunded` | Failure reported, or `lease_until` passed | |

A lease that reports a bought continue as applied clears the offer. Every end clears it, too. A purchase needs the state `awaiting_continue`, so the same offer cannot be bought twice.

`settled` and `refunded` have no way out. A trigger refuses each update of such a row.

## SettledSession

What `settledSessions` returns for each row, and what a `SettlementParticipant` gets. It is no table. It has the fields of [`game_session.settled`](contracts/domain-events.md), and `accountId`:

`gameSessionId`, `accountId`, `gameId`, `definitionVersion`, `tournamentId`, `chargedAt`, `settledAt`, `stake`, `continuesApplied`, `spend`, `outcome`, `score`, `performance`, `payout`, `durationMs`.

`settledSessions` returns pages of 500 rows, ordered by `chargedAt` and then `gameSessionId`, both rising. `after` is this pair of the last row. `seasonId` means the charges of this month in UTC. Sessions of
deleted accounts are included, so whoever shows players leaves them out with `publicAccounts`.

## game_session_continue

| Column | Type | Rule |
|---|---|---|
| `session_id`, `number` | uuid, smallint | Primary key. Number 1 or 2. Foreign key to `game_session` |
| `purchase_key` | uuid | Not null. Unique together with `session_id` |
| `price` | integer | Not null, half of the stake |
| `bought_at` | timestamptz | Not null |
| `state` | text | `bought`, `applied` or `returned` |

`applied` is set by a lease or by the settlement. A continue that is still `bought` at the settlement becomes `returned`, also if a lease named it as applied and the
result does not: the result decides. A refund sets all to `returned`.

## game_session_report

What was refused, for questions of players and for the search for defects.

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `session_id` | uuid | Not null, indexed |
| `kind` | text | `start`, `lease`, `result` or `failure` |
| `instance_id` | uuid | |
| `code` | text | The code of the answer |
| `body` | jsonb | The report, at most 8 KB |
| `received_at` | timestamptz | Not null |

One row for each `(session_id, kind, code, instance_id)`: a repetition changes nothing, so a server that repeats itself cannot fill the table. Rows are deleted after 90 days.

## outbox_event

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `position` | bigint | Identity, unique. Order of storing |
| `name`, `version` | text, integer | Not null |
| `occurred_at` | timestamptz | Not null |
| `account_id` | uuid | Null for events about several players or none |
| `payload` | jsonb | Not null, valid for the schema of `name` and `version` |
| `stored_at` | timestamptz | Not null |

## outbox_delivery

| Column | Type | Rule |
|---|---|---|
| `event_id`, `consumer`, `account_id` | uuid, text, uuid | Unique, where two nulls count as equal. `account_id` is that of the event, one of `accountsOf`, or null |
| `position` | bigint | Copied from the event |
| `occurred_at` | timestamptz | Copied from the event, for `hasPendingEvents` |
| `attempts` | integer | Not null, 0 at first. Counted before each attempt, in a transaction of its own |
| `next_attempt_at` | timestamptz | Not null |
| `consumed_at` | timestamptz | Null while open |

Indexes: `(consumer, account_id, position) where consumed_at is null`, and `(occurred_at) where consumed_at is null`. An event and its deliveries are deleted 90 days after the last
one was consumed. An event without a delivery, such as `game_session.refunded`, is deleted 90 days after `stored_at`.

## Postings in the ledger

Posted with `post` of 008. `<id>` is the session. The reference of each one is `game_session` with this identifier and the game, so that the history can name the game.

| Kind | Key | Amount for the player | When |
|---|---|---|---|
| `session_stake` | `session:<id>:stake` | − stake | Start |
| `session_continue` | `session:<id>:continue:<n>` | − price | Purchase |
| `session_payout` | `session:<id>:payout` | + payout | Settlement, only above 0 |
| `continue_refund` | `session:<id>:continue-refund` | + prices of the returned continues | Settlement, only above 0 |
| `session_refund` | `session:<id>:refund` | + stake and all bought continues | Refund |

The other side is the account `games` of the platform.

## Retention and deletion of an account

- Sessions and continues stay, because the ledger refers to them. They contain no personal data besides the opaque account identifier.
- An account with an open session cannot be deleted. The participant of this module answers `open_game_session`. The account is locked at this moment, so no start can come between.
- The export of a player contains all of their sessions with continues, without `requested`, `result_digest` and the instance. Refused reports are technical records and not part of it.
- Valkey holds nothing of this feature.

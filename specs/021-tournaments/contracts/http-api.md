# Contract: Tournaments over HTTP

**Sender**: the browser, through the [same-origin gateway](../../003-player-identity/contracts/gateway.md), and the web application while it
renders. **Receiver**: Platform API. **Version**: 1. **Owner**: 021.

> **State**: built.

The [shared rules](../../../docs/design/contracts.md#shared-rules) and the
[error envelope](../../001-engineering-foundation/contracts/http-api.md) apply. Answers have `Cache-Control: private, no-store`. Both reads take the optional
query parameter `locale`, by default and for an unknown value `en`, which decides about all texts. An attempt is started with
`POST /v1/game-sessions` of `007-game-sessions` and the field `tournamentId`. Publishing and cancelling belong to
[publications](../../023-content-management/contracts/publications.md) and
[administrative commands](../../023-content-management/contracts/admin-api.md).

| Request | Rights | Effect |
|---|---|---|
| `GET /v1/tournaments` | Everybody | None |
| `GET /v1/tournaments/{id}` | Everybody | None |
| `POST /v1/tournaments/{id}/entry` | Signed-in player | Pays the entry |

## `GET /v1/tournaments`

| Query | Rule |
|---|---|
| `state` | `scheduled`, `running`, `closing` or `ended` (contains `finalized` and `cancelled`). Required. `running` never contains a tournament whose end has passed |
| `gameId` | Optional. Only tournaments with this game |
| `limit` | 1 to 50, default 20 |
| `cursor` | Optional. The value `nextCursor` of the answer before |

Order: `scheduled` by the start, `running` and `closing` by the end, all with the earliest first. `ended` by the end, the latest first, for 30 days.

Answer 200: `{ "tournaments": [Summary], "nextCursor": string or null }`.

| Field of Summary | Rule |
|---|---|
| `id` | UUID |
| `kind` | `daily`, `weekly`, `free` |
| `state` | `scheduled`, `running`, `closing`, `finalized`, `cancelled` |
| `name`, `description`, `picture` | Text in the language of `locale`, or in English if it is missing. `description` and `picture` can be null. `picture` is `{ url, width, height, alt }`, with `alt` in the same language |
| `games` | 1 to 3 of `{ id, title, offered }`. `offered` is false if the game is hidden or retired |
| `startsAt`, `endsAt` | Instants. The end is not part of the window |
| `entryBeads`, `poolBeads`, `participants` | Integers. The pool contains all entries. For a cancelled tournament it is 0 |
| `prizes` | Three integers for the pool of this moment, or null while there are fewer than 3 entries |
| `entered` | True or false for a player, null for a guest |

## `GET /v1/tournaments/{id}`

Answer 200: all fields of Summary, and:

| Field | Rule |
|---|---|
| `now` | The time of the platform when it answered. A countdown starts from it, because the clock of a device may be wrong |
| `cancelReason` | `too_few_participants`, `administrator` or null |
| `standings` | `{ provisional, places }`, or null while it is scheduled and after it was cancelled. `provisional` is false once it is finalized |
| `standings.places` | At most 100 of `{ place, player, score, attempts, prizeBeads, isOwn }`. `isOwn` says whether it is the player who asks. `player` is `{ nickname, avatar, frame }`, where `avatar` and `frame` are `{ name, picture }` as in the public profile or null. `player` is null for a deleted or blocked player in a finalized tournament. `prizeBeads` is null while provisional |
| `mine` | Null for a guest and without an entry, otherwise `{ enteredAt, paidBeads, returned, score, attempts, place, prizeBeads }`. `place` is null without a valid attempt and after it was cancelled. `prizeBeads` is null until it is finalized, and then 0 without a prize |
| `eligibility` | Null for a guest, otherwise `{ allowed, reason, missingSessions }`. `reason` is one of the error codes below or null |

Standings are at most 5 seconds old. No field contains an account identifier.

## `POST /v1/tournaments/{id}/entry`

Header `Idempotency-Key` (UUID) and body `{ "confirmedEntryBeads": 100 }`, the price that the player saw.

Answer 201: `{ "tournamentId", "enteredAt", "paidBeads", "balanceBeads" }`. The balance is the one after the entry. A repetition, also with another key or from
another tab, gets 200 with the same entry and the present balance, and the header `Idempotent-Replay: true`.

| Status | Code | When |
|---|---|---|
| 400 | `invalid_request` | The key or the body is missing or wrong |
| 401 | `sign_in_required` | No sign-in session |
| 403 | `account_blocked` | The account is blocked |
| 404 | `not_found` | No such tournament |
| 409 | `tournament_not_running` | Before the start, from the end on, or cancelled |
| 409 | `not_enough_sessions` | Fewer than 5 settled paid sessions. `error.details.missingSessions` has the number |
| 409 | `price_changed` | `confirmedEntryBeads` is not the entry in force |
| 409 | `insufficient_balance` | The balance is below the entry |
| 409 | `idempotency_conflict` | The key was used for another tournament or price |
| 503 | `part_closed` | Entries are switched off |
| 503 | `unavailable` | The database does not answer |

An existing entry is found before every other check, except for the conflict of the key. A refusal changes nothing.

## Refusals of an attempt

The start of a session answers 409 `tournament_not_available` with `details.reason`, as in the [contract of 007](../../007-game-sessions/contracts/http-api.md#errors). This module decides the reason:

| Reason | When |
|---|---|
| `not_entered` | The player has no entry, or there is no such tournament |
| `not_running` | Before the start, from the end on, or cancelled |
| `game_not_included` | The game does not belong to the tournament |

## Part of the result of a session

`GET /v1/game-sessions/{id}` belongs to [007](../../007-game-sessions/contracts/http-api.md). For a settled attempt it contains `effects.tournament`, whose form belongs here:
`{ "tournamentId": "01941f2e-7a10-7c3e-9b52-0f6f5f0c1a77", "performance": 610 }`. It is null for a session without a tournament, and if the tournament was cancelled before the settlement. It is stored with the
settlement and never changes. Score and place are read from the tournament.

## Time limits and repetition

The web application waits 5 seconds. It repeats a read once. It repeats an entry only with the same key, after 1, 2 and 4 seconds, and then
shows that the result is not known and offers to try again with the same key.

## Examples

```http
POST /v1/tournaments/01941f2e-7a10-7c3e-9b52-0f6f5f0c1a77/entry
Idempotency-Key: 0199d2b0-7777-7000-8000-000000000007

{ "confirmedEntryBeads": 100 }
```

```json
{ "tournamentId": "01941f2e-7a10-7c3e-9b52-0f6f5f0c1a77", "enteredAt": "2027-02-01T10:15:00.000Z", "paidBeads": 100, "balanceBeads": 200 }
```

The same request of a player with 3 settled paid sessions gets 409:

```json
{ "error": { "code": "not_enough_sessions", "message": "5 settled paid sessions are required", "requestId": "0b9c…", "details": { "missingSessions": 2 } } }
```

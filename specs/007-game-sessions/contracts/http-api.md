# Contract: HTTP API of Game Sessions

**Version**: 1 | **From → to**: browser → [gateway](../../003-player-identity/contracts/gateway.md) → Platform API | **Owner**: 007 game sessions

All paths start with `/v1/game-sessions`.

## Rules for all requests

- **Rights**: a signed-in player, and only for their own sessions. A session of somebody else is answered like one that does not exist.
- **Keys**: every `POST` except the one for a ticket needs `Idempotency-Key`. The [shared rules](../../../docs/design/contracts.md#shared-rules) apply:
  the same key with the same content gets the outcome of the first request, with status 200 and `Idempotent-Replay: true`. The session in it has its present state. A
  refused request stores no key, so it can be repeated.
- **Time limit and repetition**: 10 seconds in the browser, then the same request with the same key.
- **Language**: optional query parameter `locale`, by default and for an unknown value `en`. It only decides the title of a game.
- **Caching**: `Cache-Control: private, no-store`.
- **Errors**: the existing envelope, with an additional field `details` where the table names one.

| Path | Purpose |
|---|---|
| `POST /` | Start a paid session or an extra attempt |
| `GET /` | The open session, or past sessions |
| `GET /{id}` | One session |
| `POST /{id}/ticket` | New tickets for an open session |
| `POST /{id}/continues` | Buy the offered continue |
| `POST /{id}/cancel` | Cancel before the start |

## The session

| Field | Type | Meaning |
|---|---|---|
| `id` | UUID | |
| `game` | `{ id, title }` | The title of today |
| `state` | string | `charged`, `active`, `awaiting_continue`, `settled`, `refunded` |
| `manifest` | object or null | Only while the session is open: the manifest of the game in the version that was in force at the charge, in the form of the [game manifest](../../001-engineering-foundation/contracts/game-manifest.md). The page opens the frame with it, also after a reload and for a game that was withdrawn. Null after the end, or if the origin of this version is not trusted any more. Then the game cannot be opened again, and the session ends as left |
| `stake` | integer | |
| `tournamentId` | UUID or null | |
| `chargedAt`, `startedAt`, `endedAt` | instant or null | |
| `continues` | list of `{ number, price, state }` | `state` is `bought`, `applied` or `returned` |
| `offer` | `{ number, price, expiresAt }` or null | Only in `awaiting_continue` |
| `result` | object or null | Only when `settled`: `outcome`, `score`, `performance`, `durationMs`, `spend`, `payout`, `returned` |
| `effects` | object or null | Only when `settled`: `loyalty`, `progression` and `tournament`, as each participant stored them. A part is null if its feature did not take part in the settlement, so `tournament` is null without a tournament |
| `refund` | `{ reason, amount }` or null | Only when `refunded`. Reasons as in the [events](domain-events.md) |

A part that is not null contains at least `loyalty.stitches`, `progression.xp`, or for an attempt `tournament.performance`. What else is in the three parts belongs to 009, 011 and
021. Quests and achievements follow a moment later from an event, and are read there.

`effects` never changes after the settlement. `loyalty.stitches` is the amount at that moment. If `loyalty.provisional` is true, the page says that a difference can be added after the closing of the last season, and
links to the loyalty page of 009.

## Start

Body: `{ "gameId": "meteor-rush", "stake": 50, "tournamentId": null }`, or for an extra attempt `{ "extraAttemptOf": "<id of the ended session>" }`. Never both. An extra attempt
takes game, stake and tournament from the earlier session.

Answer 201: `{ "session": …, "ticket": "…" }`. A repetition gets the session in its present state, with a new ticket, or `null` if it has ended.

## List

`GET /?state=open` answers `{ "sessions": [] }` with no or one session. `GET /?state=ended&cursor=…` answers `{ "sessions": […], "nextCursor": "…" }`: 20 sessions, by the instant of the charge,
newest first. `nextCursor` is null at the end. A session that is charged meanwhile appears in none of the later pages. The items have the fields of a session.

## Ticket

No body. Answer 200: `{ "ticket": "…", "continueTicket": "…" }`. `ticket` is for `start` while the session is `charged`, otherwise for `resume`. `continueTicket` is null
unless a bought continue was not applied yet.

## Continue

Body: `{ "number": 1 }`, the number of the offer. Answer 201: `{ "session": …, "continueTicket": "…" }`. The price is half of the stake.
A repetition gets the session in its present state. `continueTicket` is null in it if the continue was applied already, or if the session has ended.

## Cancel

No body. Answer 200: `{ "session": … }`, in the state `refunded` with the reason `player_cancelled`.

## Errors

| Status and code | Request | Details | Meaning |
|---|---|---|---|
| 400 `invalid_request` | all | | Wrong form, or a stake that is not offered |
| 401 `sign_in_required` | all | | Guest |
| 403 `account_blocked` | all but `GET` | | |
| 404 `not_found` | `{id}` | | No such session of this player |
| 409 `idempotency_conflict` | start, continue, cancel | | Same key, other content |
| 409 `insufficient_balance` | start, continue | | Nothing was charged |
| 409 `session_open` | start | `sessionId`, `gameId` | There is an open paid session |
| 409 `game_not_available` | start | | Unknown, hidden or retired |
| 409 `tournament_not_available` | start | `reason`: `not_entered`, `not_running` or `game_not_included` | |
| 409 `attempt_not_available` | start | | The session of `extraAttemptOf` is still open, or not from this player |
| 409 `arena_full` | start | | 120 paid sessions are open |
| 429 `rate_limited` | start | | More than 10 starts within 60 seconds. Header `Retry-After` |
| 503 `part_closed` | start | | An administrator switched new paid sessions off |
| 409 `no_offer` | continue | | Nothing is offered, the time has ended, or another number is offered |
| 409 `not_cancellable` | cancel | | The session has started or ended |
| 409 `session_closed` | ticket, continue | | The session has ended |
| 503 `unavailable` | all | | Repeat with the same key |

## Waiting for the end

When the play protocol says that the game ended, the page asks for `GET /{id}` every 500 milliseconds for 10 seconds and then every 5 seconds, until the
state is final or 90 seconds have passed. The news of quests and achievements follow from the settlement on, in the schedule of the [play page](../../006-game-integration/plan.md). A refund after a lost Game Server can take 75 seconds. The numbers of the game are shown at once. Everything about value waits for this answer.

## Examples

```http
POST /v1/game-sessions
Idempotency-Key: 0199d2b0-5555-7000-8000-000000000005

{ "gameId": "meteor-rush", "stake": 50, "tournamentId": null }

201 Created
{ "session": { "id": "0199d2b0-7c1e-7a30-8a51-3f0c2b9e4d10", "game": { "id": "meteor-rush", "title": "Meteor Rush" }, "state": "charged",
  "manifest": { "id": "meteor-rush", … }, "stake": 50, "tournamentId": null, "chargedAt": "2026-12-27T12:00:00.000Z", "startedAt": null, "endedAt": null, "continues": [],
  "offer": null, "result": null, "effects": null, "refund": null }, "ticket": "eyJhbGciOi…" }
```

```http
409 Conflict
{ "error": { "code": "session_open", "message": "Another paid session is open", "requestId": "…",
  "details": { "sessionId": "0199d2b0-7c1e-7a30-8a51-3f0c2b9e4d10", "gameId": "memory-grid" } } }
```

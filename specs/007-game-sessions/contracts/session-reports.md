# Contract: Session Reports

**Version**: 1 | **From → to**: Game Server → Platform API | **Owner**: 007 game sessions

The Game Server says what happens to paid sessions. Paths start with `/internal/v1/game-sessions/{id}`, where `id` is the claim `sid` of the ticket.
The Platform API answers them only on its internal listener, `INTERNAL_HOST:INTERNAL_PORT` (4001). In production this is its address in the network `knit-arcade-internal`, which has no public
route. The public listener answers these paths with 404, and the gateway of the web application does not forward them.

## Rules for all reports

- **Rights**: header `Authorization: Bearer <credential>` with the service credential `game-server`. Without a right one: 401 `invalid_credential`.
- **Form**: `POST` with JSON of at most 8 KB. Unknown fields are ignored.
- **Instance**: `instanceId` is a UUID that a process of the Game Server creates at its start. The first accepted start binds the session to it.
- **Time limit**: 5 seconds. Without an answer, or after a 5xx or 429, the Game Server repeats the same report with the
  [shared pauses](../../../docs/design/contracts.md#shared-rules). Answers with another 4xx are final and not repeated.
- **Durations** are seconds, and refer to the clock of the Platform API. The Game Server counts them from the arrival of the answer, so the clocks
  need not agree.
- **Errors** use the existing envelope.

| Status and code | Meaning | What the Game Server does |
|---|---|---|
| 400 `invalid_request` | The report has the wrong form | Ends the game and sends `failure` with `module_crash` |
| 401 `invalid_credential` | Wrong credential | Raises an alarm. The leases run out |
| 404 `not_found` | No such paid session | Drops the game |
| 409 `not_started` | A report other than the start for a `charged` session | Drops the game |
| 409 `wrong_instance` | The session belongs to another instance | Drops the game |
| 409 `session_closed` | The session is `settled` or `refunded`. The report is recorded and changes nothing | Ends the game without a result |
| 409 `idempotency_conflict` | The same `resultId` with other content | Raises an alarm and drops the game |
| 422 `invalid_result` | The result breaks a rule. Nothing changed | Sends `failure` with `module_crash` |

## Start

`POST …/start`: once, before the player sees anything of the game.

| Field | Rule |
|---|---|
| `instanceId` | UUID |
| `moduleVersion` | Full version of the rules, such as `1.4.2`. Its main version is that of the ticket |

Answer 200:

| Field | Meaning | Value |
|---|---|---|
| `remainingSeconds` | Until the Game Server has to end the game with its present score | 870 − seconds since the charge |
| `offerSeconds` | Until the last moment at which a continue can be offered | 780 − seconds since the charge, at least 0 |
| `leaseSeconds` | Life of the session after each report that renews it | 60 |
| `renewEverySeconds` | Interval of the renewals | 10 |
| `disconnectSeconds` | All interruptions of the connection together, then the session ends as left | 60 |
| `maxContinues` | Continues in one session | 2 |

Repeated by the same instance, it gives the same answer with the present durations and renews the lease. By another instance: `wrong_instance`. A start later than 120 seconds after the
charge is accepted as long as the session was not refunded.

## Lease

`POST …/lease`: every 10 seconds from the beginning of the game, which follows the accepted start, until the result is accepted, and at once when an offer begins or a continue was applied.
If no page waits for the confirmation, no game begins and no renewal comes. The session is then `active` for 60 seconds. A new ticket, which has the purpose `resume`, lets the Game Server repeat the start and begin.
Otherwise the lease runs out, and the session is refunded.

| Field | Rule |
|---|---|
| `instanceId` | UUID |
| `sequence` | Integer that rises with each renewal of this session |
| `phase` | `running`, `paused` or `awaiting_continue` |
| `continuesApplied` | Integer from 0 to 2 |
| `offer` | `{ "number": 1 }` or `{ "number": 2 }`. Present for `awaiting_continue` only |

Answer 200:

| Field | Meaning |
|---|---|
| `leaseSeconds` | 60, or less near the end: the lease never goes beyond 900 seconds after the charge |
| `offer` | For `awaiting_continue`: `{ "number", "buySeconds", "holdSeconds" }`, or `null` if no continue may be offered. Otherwise `null` |

- `buySeconds` starts at 30: so long can the player buy. `holdSeconds` is 5 more: so long the Game Server waits for the ticket. Repeating the renewal
  does not extend them.
- The offer is refused with `null` if its number is not one more than the continues applied, if it is above 2, or if it is reported more than 780 seconds after
  the charge. The Game Server then ends the session as `defeated`.
- If the connection is lost during an offer, the phase stays `awaiting_continue`, and the times of the offer go on.
- `running` ends an offer that was not bought. A renewal with a lower `sequence` than the last one renews the lease, and its other fields are ignored.
- A renewal that repeats an offer whose continue was bought meanwhile gets the remaining times again, at least 0, and changes nothing else. It is never answered with `null`, so the Game Server goes on waiting for
  the ticket. The offer is over when a renewal reports this continue as applied, or with the end of the session.

## Result

`POST …/result`: once for each session, repeated with the same `resultId` until it is answered, for at most 15 minutes. The lease is renewed meanwhile.

| Field | Rule |
|---|---|
| `instanceId` | UUID |
| `resultId` | UUID, created once for this result |
| `outcome` | `completed`, `defeated` or `abandoned` |
| `score` | Integer from 0 to the highest score of the game in the catalog |
| `performance` | Integer from 0 to 1000 |
| `continuesApplied` | Integer from 0 to the number of bought continues |
| `durationMs` | Integer from 0 to 900 000. Game time without pauses. Recorded, decides nothing |
| `metrics` | Object with at most 20 numbers. Names have at most 40 characters. Recorded, decides nothing |

`completed` is refused if less time passed since the accepted start than the shortest duration of the game in the catalog. For a shortest duration of 0
nothing is too short.

Answer 200: `{ "state": "settled" }`. The value of the result is not part of the answer, because the Game Server must not know it. The same `resultId`
with the same content gets this answer again, with the header `Idempotent-Replay: true`. If the settlement fails, the answer is 503 and nothing was stored.

## Failure

`POST …/failure`: the Game Server cannot bring the session to a result.

| Field | Rule |
|---|---|
| `instanceId` | UUID |
| `reason` | `module_crash`, `module_unresponsive` or `server_shutdown` |

Answer 200: `{ "state": "refunded" }`. A repetition gets `session_closed`, which has the same meaning for the Game Server.

## Order

Whichever end is stored first is final. After the Platform API returns from an interruption, it waits 90 seconds before it refunds because of time, so that waiting
reports arrive first.

## Examples

A result that is accepted:

```http
POST /internal/v1/game-sessions/0199d2b0-7c1e-7a30-8a51-3f0c2b9e4d10/result
Authorization: Bearer …

{ "instanceId": "0199d2a0-1111-7000-8000-000000000001", "resultId": "0199d2b2-2222-7000-8000-000000000002", "outcome": "defeated",
  "score": 1728, "performance": 720, "continuesApplied": 1, "durationMs": 84200, "metrics": { "stars": 14 } }

200 OK
{ "state": "settled" }
```

A result that comes after the refund:

```http
409 Conflict
{ "error": { "code": "session_closed", "message": "The session has already ended", "requestId": "…" } }
```

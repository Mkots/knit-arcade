# Contract: Domain Events

**Version**: 1 | **From → to**: module of the Platform API → other modules | **Owner**: 007 game sessions

How a module tells others what happened, if they need not take part in its transaction. Everything stays inside of the process and PostgreSQL. The list of all
events with producers and consumers is in the [foundations](../../../docs/design/foundations.md#events). This contract has the envelope, the
delivery, and the two events of game sessions. The payload of every other event is in the data model or a contract of its producer.

## Envelope

| Field | Type | Rule |
|---|---|---|
| `id` | UUID version 7 | Different for each event |
| `name` | string | From the list of the foundations |
| `version` | integer | Of the payload. Rises when a field is removed, renamed or changes its meaning |
| `occurredAt` | instant | The cause, not the moment of storing. For a paid session its charge, for a tournament the last millisecond before its end |
| `accountId` | UUID or null | The player it is about. Null for an event about several, or about none |
| `payload` | object | Validated by the consumer |

## Publishing

`publish(tx, { name, version, occurredAt, accountId, payload })` stores the event and its open deliveries in the transaction of its cause. If the transaction is
undone, the event never existed. The producer knows no consumer. `publish` checks the payload with the shared schema of its name and version first, so a wrong payload is a defect of the producer and never reaches a consumer.

## Consuming

A consumer has a permanent name such as `leaderboards.game`, a list of event names, and `handle(tx, event, accountId)`.

- **A delivery** is one event for one consumer and one account. For an event with an `accountId`, there is one for each consumer. For an event without
  one, a consumer may offer the pure function `accountsOf(event)`: it then gets one delivery for each account that the function names, each in a transaction of
  its own, so that a tournament with 1000 participants never locks 1000 wallets at once. If the function names nobody, there is no delivery.
  Without this function, the consumer gets one delivery with `accountId` null. `accountsOf` runs inside of `publish`. It only reads the payload and never throws for a valid one, and its owner tests that.
- Each delivery is made **at least once**. The effect and the note that it was consumed are committed together, so
  the effect in PostgreSQL happens **once**. The transaction belongs to the delivery. `handle` never opens its own.
- A consumer that grants something calls `lockAccount` before it takes any other lock, and reads the clock afterwards.
- `handle` may publish events. They get the `occurredAt` of the event that caused them, unless their contract says otherwise.
- `handle` never waits for the network. For Valkey it returns a function that runs after the commit. If that function fails, the
  copy is wrong until it is rebuilt, and the delivery is not repeated. The consumer therefore needs a way to rebuild it.
- Deliveries for one account reach a consumer in the order in which the events were stored. Between accounts, and without an account, there is no order.
- An event of one account normally reaches its consumers within 1 second after the commit. An event for 1000 accounts needs longer, and does not hold up the others.
- If `handle` fails, the delivery is repeated after 1, 2, 4, 8, 16 and then every 30 seconds. Until it succeeds, this consumer gets no later event of the same
  account. Other consumers and accounts are not affected.
- Each attempt is counted in a transaction of its own **before** `handle` runs, together with the time of the next one. An event that ends the whole process is therefore counted as well.
- After 10 failed attempts an alarm is raised. The repetition goes on, and nothing is dropped.
- A consumer that is added later gets the events from then on. For the time before, it uses a function of the producer, such as `settledSessions`.
- An event is deleted 90 days after its last delivery was consumed, and one without any delivery 90 days after it was stored.

`hasPendingEvents(tx, { occurredBefore })` says whether any delivery of an event with an earlier cause is still open. An event counts as processed only when all its
accounts are done. Seasons use this before they close.

## `game_session.settled`, version 1

Published once by the settlement. `occurredAt` is the instant of the charge. The player is the `accountId` of the envelope.

| Field | Type | Rule |
|---|---|---|
| `gameSessionId` | UUID | |
| `gameId` | string | |
| `definitionVersion` | integer | Version of the game in the catalog at the charge |
| `tournamentId` | UUID or null | |
| `chargedAt`, `settledAt` | instant | |
| `stake` | integer | 10, 20, 50 or 100 |
| `continuesApplied` | integer | 0 to 2 |
| `spend` | integer | Stake and applied continues |
| `outcome` | string | `completed`, `defeated` or `abandoned` |
| `score` | integer | |
| `performance` | integer | 0 to 1000 |
| `payout` | integer | |
| `durationMs` | integer | |

## `game_session.refunded`, version 1

Published once by the refund. `occurredAt` is the instant of the charge. No consumer grants anything for it.

| Field | Type | Rule |
|---|---|---|
| `gameSessionId`, `gameId`, `tournamentId`, `chargedAt`, `stake` | | As above |
| `refundedAt` | instant | |
| `amount` | integer | Stake and all bought continues |
| `reason` | string | `not_started`, `lease_expired`, `module_crash`, `module_unresponsive`, `server_shutdown` or `player_cancelled` |

## Examples

Consumed:

```json
{
  "id": "0199d2b2-3333-7000-8000-000000000003", "name": "game_session.settled", "version": 1,
  "occurredAt": "2026-12-27T12:00:00.000Z", "accountId": "0199c000-4444-7000-8000-000000000004",
  "payload": {
    "gameSessionId": "0199d2b0-7c1e-7a30-8a51-3f0c2b9e4d10", "gameId": "meteor-rush", "definitionVersion": 3, "tournamentId": null,
    "chargedAt": "2026-12-27T12:00:00.000Z", "settledAt": "2026-12-27T12:01:31.250Z", "stake": 50, "continuesApplied": 1, "spend": 75,
    "outcome": "defeated", "score": 1728, "performance": 720, "payout": 54, "durationMs": 84200
  }
}
```

Failing: the consumer `quests` throws for this event because the database refuses its row. Its transaction is undone, the delivery stays open and is
repeated after 1 second. `leaderboards.game` has consumed the event meanwhile.

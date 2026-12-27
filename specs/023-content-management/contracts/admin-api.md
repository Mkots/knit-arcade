# Contract: Administrative Commands and Queries

How administrators act on players, tournaments and switches, and read histories. The requirements are in the
[specification](../spec.md). The schemas are in `packages/contracts/src/admin-api.ts`.

> **State**: built. `sessions` and the cancelling of a tournament answer 503 until 007 and 021 are connected, and `level` is left out until 011 is.

| | |
|---|---|
| Sender → receiver | CMS → Platform API |
| Version | 1, in the path `/internal/v1/admin` |
| Address | The internal listener of the Platform API, as for [publications](publications.md) |
| Rights | A [proof](publications.md#proof) with the permission of the request. The Platform API checks it, whatever the CMS showed |
| Time limit | 5 seconds |
| Repetition | Queries and commands after 1, 2 and 4 seconds. A command keeps its key. After that the CMS says that the result is not known, and offers to ask again with the same key |

## Overview

| Request | Permission | Carried out by |
|---|---|---|
| `POST /players/search` | `players.read`, for the email address also `players.email` | 003, 008, 011 |
| `GET /players/{accountId}/transactions` | `wallets.read` | 008 |
| `GET /players/{accountId}/sessions` | `sessions.read` | 007 |
| `POST /players/{accountId}/block`, `POST /players/{accountId}/unblock` | `players.block` | 003 |
| `POST /players/{accountId}/adjustments` | `wallets.adjust` | 008 |
| `POST /tournaments/{tournamentId}/cancel` | `tournaments.cancel` | 021 |
| `GET /switches` | any administrator | 023 |
| `POST /switches/{part}` | `switches.change` | 023 |
| `GET /audit` | `audit.read` | 023 |

`wallets.read` and `wallets.adjust` are separate. An adjustment does not need the right to read, and its answer has the new balance of the adjusted currency only.

## Queries

### Find a player

A `POST`, so that an email address is in no address and in no log. It changes nothing but the audit.

```http
POST /internal/v1/admin/players/search
{ "by": "nickname", "value": "WoollyOtter4821" }

200
{ "accountId": "0197f3b0-…", "nickname": "WoollyOtter4821", "registeredAt": "2027-01-02T10:00:00.000Z", "state": "blocked",
  "block": { "since": "2027-01-19T08:00:00.000Z", "endsAt": null, "reason": "Several accounts in one tournament" },
  "email": { "address": "otter@example.com", "confirmed": true },
  "balances": { "beads": 412, "stitches": 9300 }, "level": 12 }
```

| Field | Rule |
|---|---|
| `by` | `nickname`, compared without case, `email`, compared as at the sign-in, or `accountId`. Always the whole value |
| `state` | `active`, `blocked` or `deleted` |
| `block` | `null` unless blocked |
| `email` | Left out without `players.email`. `by: "email"` without it is answered with 403 `forbidden`, whether the address exists or not |
| `balances` | Left out without `wallets.read` |
| `level` | In the current season |

Nobody found: 404 `not_found`. A deleted account is only found by `accountId`, with `nickname`, `email` and `registeredAt` `null` and without `level`. `deleted` is the name here for the state
`closed` of 003.

### Transactions

`GET /players/{accountId}/transactions?from=2027-01-01&to=2027-01-31&kind=session_payout&cursor=…`

`from` and `to` are days in UTC and both included. `kind` is one of 008. All are optional. Answers up to 50 transactions, newest first:

```json
{ "entries": [ { "id": "0197f3c1-…", "kind": "admin_adjustment", "key": "admin:0197f3c0-…", "at": "2027-01-20T09:31:00.000Z",
  "currency": "beads", "amount": 500, "balanceAfter": 912, "reference": { "type": "command", "id": "0197f3c0-…" },
  "administratorId": "0197a000-…", "reason": "Lost prize after the failure of 19 January" } ],
  "next": "b3BhcXVl" }
```

A transaction that changes both currencies has one entry for each. They follow each other and are never on different pages, so a page can have up to 100 entries. `reference.type` is one of the ledger of 008. `administratorId` and `reason` are `null` except for a correction, and
`reason` also after the deletion of the account. The CMS finds the name of the administrator in its own accounts, which are never deleted once they acted.

### Sessions

`GET /players/{accountId}/sessions?from=…&to=…&gameId=meteor-rush&cursor=…`

The day is the one of the charge. Answers up to 50 entries, newest first:

```json
{ "entries": [ { "id": "0197f3d0-…", "gameId": "meteor-rush", "tournamentId": null, "state": "settled", "stake": 50, "continuesPaid": 1,
  "continuesApplied": 1, "chargedAt": "2027-01-20T08:00:00.000Z", "startedAt": "2027-01-20T08:00:02.000Z",
  "endedAt": "2027-01-20T08:02:10.000Z", "outcome": "completed", "score": 1728, "performance": 720, "payout": 54, "refund": null, "failure": null } ],
  "next": null }
```

Fields without a value yet are `null`. `failure` names the cause of a refund as 007 defines it. An account that never existed is answered with 404, one without entries
with an empty list. The transactions of a session have it as their `reference`; the CMS loads them with `GET /players/{accountId}/transactions?referenceId={sessionId}`.

### Audit

`GET /audit?administratorId=…&action=wallet.adjust&targetId=…&from=…&to=…&cursor=…`

```json
{ "entries": [ { "id": "0197f3e0-…", "at": "2027-01-20T09:31:00.000Z", "administrator": { "id": "0197a000-…", "name": "Mara" },
  "action": "wallet.adjust", "target": { "type": "player", "id": "0197f3b0-…" }, "reason": "Lost prize after the failure of 19 January",
  "result": "done", "details": { "currency": "beads", "amount": 500 } } ], "next": null }
```

Up to 50 entries, newest first. `result` is `done` or the code of the refusal. Actions: `definition.publish`, `definition.withdraw`, `preview.create`, `player.search`,
`player.block`, `player.unblock`, `wallet.adjust`, `wallet.read`, `sessions.read`, `tournament.cancel`, `switch.change`. A search is recorded with the way of searching
and the account that was found, never with the searched value. Reading the audit is not recorded.
After the deletion of a player, `reason` is `null` and `reasonErased` is `true` in the entries about this account. Otherwise the field is left out.

## Commands

Each command has the header `Idempotency-Key` with a UUID and a `reason` of 10 to 500 characters after leading and trailing spaces were removed.

1. The Platform API records the key, calls the owner of the data and writes the audit, all in one transaction.
2. A repeated key with the same request gets the first answer, also if this was a refusal by the owner, with `Idempotent-Replay: true`. With another request or another
   administrator it gets 409 `idempotency_conflict`.
3. A second request that arrives while the first one runs waits for it.
4. A request that is refused before the owner is called (400, 401, 403, 429), and a failure (500, 503), is not recorded under the key. A refusal by the owner is recorded with its status, also a 400 `invalid_request`.

Keys are kept for 30 days. The operation of the owner has the key `admin:<key>`, which stays unique in the ledger for good.

### Block and unblock a player

`{ "reason": "Several accounts in one tournament", "endsAt": "2027-02-01T00:00:00.000Z" }`, with `endsAt` `null` for no end. Unblocking has a `reason` only.
200 `{ "state": "blocked", "endsAt": … }`. 003 owns the effect, the limits of `endsAt`, and the answers. A new block replaces one in force, lifting without a block is 409 `not_blocked`, and a closed account is 404 `not_found`.

### Adjust a balance

```http
POST /internal/v1/admin/players/0197f3b0-…/adjustments
Idempotency-Key: 0197f3c0-…
{ "currency": "beads", "amount": 500, "reason": "Lost prize after the failure of 19 January" }

200
{ "transactionId": "0197f3c1-…", "currency": "beads", "balanceAfter": 912 }
```

`amount` is an integer other than 0, negative to remove. 008 owns its limits. Outside of them: 400 `invalid_request`. More than the player has:

```http
409
{ "error": { "code": "insufficient_balance", "message": "The player has 412 beads", "requestId": "0197f3c2-…" } }
```

The number is part of the message only with the permission `wallets.read`.

### Cancel a tournament

`{ "reason": "The game had a defect" }`. 200 `{ "state": "cancelled", "returnedEntries": 10 }`. 021 owns the conditions. Finalized meanwhile: 409 with its code.

### Change a switch

`GET /switches` answers `{ "parts": [{ "part": "shop", "open": true, "changedAt": null, "reason": null }] }` with all parts: `registration`, `paid_sessions`,
`tournament_entries`, `shop`, `exchange`.

`POST /switches/{part}` with `{ "open": false, "reason": "Wrong price shown since 09:00" }` answers 200 with the new state of the part. Setting the state it already has is
accepted, records the reason and changes nothing else, so `changedAt` stays as it was. An unknown part is answered with 404.

## Endpoints of the CMS

The browser never talks to the platform. The pages of the CMS use the same paths below `/api/platform`, such as `POST /api/platform/players/{accountId}/block`, with the header `Idempotency-Key` for commands.
The CMS checks the permission, signs the proof and passes the answer on. It adds `administrators` to transactions, an object from identifiers to names.

| Status | Meaning |
|---|---|
| 200 | The answer of the platform |
| 403 | The permission is missing. A command leaves `command.refused` in the audit of the CMS |
| 503 | The platform did not answer after all repetitions. For a command, the result is not known, and the same key asks again |
| Others | The refusal of the platform, as `{ "errors": [{ "message": … }] }` with its reasons in the text |

## Errors

| Status | Code | Meaning |
|---|---|---|
| 400 | `invalid_request` | The form or a limit is wrong, `details.reasons` as for [publications](publications.md#reasons-of-a-refusal) |
| 401 | `invalid_proof` | Missing, expired, for another request, or not signed by the CMS |
| 403 | `forbidden` | The proof lacks the permission. `details.permission` names it |
| 404 | `not_found` | No such player, tournament or part |
| 409 | `idempotency_conflict`, `insufficient_balance`, codes of the owner | Nothing changed |
| 503 | `unavailable` | Nothing changed, or the result is not known. Repeat with the same key |

## Interface inside of the Platform API

023 defines `AdminOperations`, and the composition root fills it with functions of the owners. 023 never reads their tables.

| Function | Owner | Result |
|---|---|---|
| `findAccount(tx, { nickname }` or `{ email }` or `{ accountId })` | 003 | Account with state, block, registration and email address, or nothing |
| `blockAccount(tx, { accountId, reason, endsAt, administratorId })`, `unblockAccount(tx, { accountId, reason, administratorId })` | 003 | New state, or a refusal |
| `adjustBalance(tx, { accountId, currency, amount, reason, key, actor })` | 008 | Transaction and new balance, or a refusal |
| `transactionsForAdmin(tx, { accountId, from, to, kind, referenceId, after })` | 008 | Up to 50 transactions with all their entries |
| `sessionsForAdmin(tx, { accountId, from, to, gameId, after })` | 007 | Up to 50 entries |
| `cancelTournament(tx, { tournamentId, reason, actor })` | 021 | New state and number of entries, or a refusal |
| `balances(tx, accountId)`, `levelOf(tx, accountId, seasonId)` | 008, 011 | As in the [foundations](../../../docs/design/foundations.md#functions-between-modules) |

`actor` is `{ administratorId, name }`. A refusal is `{ status: 'refused', code }`, and the function has then changed nothing. It is final for this key.
Something that may succeed later, such as `unavailable`, is not a refusal: the function throws, the whole transaction is undone with its key, and the answer is 503.

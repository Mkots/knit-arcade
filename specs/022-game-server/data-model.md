# Data Model: Game Server

There is no table, no key in Valkey and no file. Everything here is in the memory of the process and is lost with it. Lasting data about paid sessions belongs to
[game-sessions](../007-game-sessions/spec.md). Nothing here identifies a player, so the export and the deletion of an account do not concern this feature.

## Running session, in the server process

| Field | Type | Rule |
|---|---|---|
| `key` | text | `sid` of the ticket, or a random UUID for a demo. Unique |
| `mode` | `paid`, `demo` | Never changes |
| `gameId`, `moduleVersion` | text | From the registry |
| `state` | see below | |
| `address` | text | Only for a demo, to count. Never logged |
| `lastHandled` | integer | From 0, never falls |
| `lastView`, `serverSeq` | text, integer | The newest view and its number |
| `connection` | connection or none | At most one |
| `interruptionLeftMs` | integer | From `disconnectSeconds`. Never rises |
| `endsAt`, `offerEndsAt` | monotonic time | From the answers of the Platform API |
| `continuesApplied` | integer | 0 to 2 |
| `leaseSequence` | integer | Rises with each renewal |
| `result` | result or none | Written once, with a `resultId` |

## State of a session

| State | Entered by | Leaves to |
|---|---|---|
| `starting` | Admission of a paid session. No game exists and no lease is renewed | `running` when the start is confirmed while a connection waits. Otherwise it stays, also with a late confirmation, and is removed 60 seconds after the latest attempt |
| `running` | Created, resumed, continued. From here on the lease is renewed | `paused`, `asking`, `ended`, `failed` |
| `paused` | Connection lost while `running` | `running`, `ended` with `abandoned`, `failed` |
| `asking` | Defeat with `continueAllowed` in a paid session | `offered`, `ended` with `defeated`, `failed` |
| `offered` | Offer confirmed | `running`, `ended` with `defeated`, `failed` |
| `ended` | One result exists | removed 5 minutes later, and not before the report was answered or given up |
| `failed` | Worker failed, or the platform closed the session | removed after the report of the failure |

- `asking` and `offered` are the phase `awaiting_continue` of the play protocol and of the lease. They do not depend on the connection.
- A demo starts in `running` and only knows `running` and `ended`. A lost connection removes it.
- A session counts for the capacity from `starting` until `ended` or `failed`.

## State of a game, in the worker

| Field | Type | Rule |
|---|---|---|
| `state` | plain data of the module | At most 256 KB as JSON, checked by the shared tests |
| `seed` | text | 32 hexadecimal digits. Never leaves the worker after `create` |
| `steps` | integer | Number of steps that were made |
| `elapsedMs` | integer | Game time without pauses |
| `running` | boolean | Whether time passes |

## Other data in memory

| Data | Kept |
|---|---|
| `jti` of each used ticket | Until the ticket expires |
| Numbers for the log of a minute | Until the line is written |
| Failures of a worker, for the pause before its next start | Until 60 seconds without a failure |
| `instanceId` | A UUID for the life of the process |

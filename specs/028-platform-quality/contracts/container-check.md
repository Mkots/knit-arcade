# Contract: Check of the Backend Container

| | |
|---|---|
| **Sender, receiver** | Docker in the container of the Platform API → the Platform API, `GET /health/serving` |
| **Version** | None. It is an operational address like `/health/live` and `/health/ready` of the [foundation](../../001-engineering-foundation/contracts/http-api.md) |
| **Owner** | platform-quality (028) |
| **Rights** | None. It reveals only whether the database answers |
| **State** | Designed, not built |

It says whether the backend can serve with what it cannot replace. The ephemeral store is not asked, because every feature works without it.

| Status | Body | When |
|---|---|---|
| 200 | `{ "status": "serving", "dependencies": { "database": "up" } }` | The database answered |
| 503 | `{ "status": "unavailable", "dependencies": { "database": "down" } }` | The database did not answer within 3 seconds |

- `infrastructure/stacks/api.yaml` asks every 5 seconds, waits 5 seconds and gives up after 12 failures, as today. A release and a rollback wait for this check.
- `/health/ready` is unchanged and answers 503 without the ephemeral store. The check of production uses it, so it still reports the missing store.
- There is no repetition by the caller except the next check.

## Successful example

The ephemeral store is down:

```http
GET /health/serving

200 OK
{"status":"serving","dependencies":{"database":"up"}}
```

At the same time, `GET /health/ready` answers 503 with `{"status":"unavailable","dependencies":{"database":"up","valkey":"down"}}`.

## Failing example

```http
GET /health/serving

503 Service Unavailable
{"status":"unavailable","dependencies":{"database":"down"}}
```

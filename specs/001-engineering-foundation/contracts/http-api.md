# Contract: HTTP API

The schemas are in [`packages/contracts`](../../../packages/contracts/src/index.ts).

| Request | Status | Body |
|---|---|---|
| `GET /health/live` | 200 | `{ "status": "alive" }` |
| `GET /health/ready` | 200 | `{ "status": "ready", "dependencies": { "database": "up", "valkey": "up" } }` |
| `GET /health/ready` | 503 | `{ "status": "unavailable", "dependencies": { "database": "down", "valkey": "up" } }` |
| any other path | 404 | error envelope with the code `not_found` |
| unexpected error | 500 | error envelope with the code `internal_error` |

```json
{ "error": { "code": "not_found", "message": "The requested resource does not exist", "requestId": "…" } }
```

- Each response has the header `x-request-id`. The backend creates the identifier and does not take one from the client.
- Browsers may read responses only from the configured origin of the web application.
- The HTTP server refuses a request that is not valid HTTP by itself, with the status 400 and without a body.
- A readiness check waits at most 2 seconds for a dependency.

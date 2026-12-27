# Contract: Season over HTTP

**Sender**: the page `/season`, through the [gateway](../../003-player-identity/contracts/gateway.md). **Receiver**: Platform API. **Version**: 1, paths below `/v1`.

Every answer has `Cache-Control: private, no-store`. What a guest page may be stored for is decided by the [web application](../plan.md#page). The [shared rules](../../../docs/design/contracts.md#shared-rules) and the [error envelope](../../001-engineering-foundation/contracts/http-api.md) apply. Both requests only read, so a repetition needs no key. The web application
waits 5 seconds, repeats a failed request once, and then shows the error with a button.

## GET /v1/season

**Rights**: everybody.

| Parameter | Rule |
|---|---|
| `locale` | Optional, `en` by default and for an unknown value. A text that is missing in this language comes in English |

| Field | Type | Rule |
|---|---|---|
| `now` | instant | Clock of the platform |
| `season.id` | `YYYY-MM` | |
| `season.name` | string or null | In the asked language. Null without a definition: the page uses month and year |
| `season.description` | string or null | As `name` |
| `season.theme` | string | `classic`, `spring`, `summer`, `autumn` or `winter`. An unknown value counts as `classic` |
| `season.startsAt`, `season.endsAt` | instant | The end is excluded |
| `previous` | object or null | The season before, with `id`, `name` and `state`, which is `closing` or `finalized`. Null in the first season |

```json
{
  "now": "2027-02-01T00:04:00.000Z",
  "season": {
    "id": "2027-02",
    "name": "Frost and Fibre",
    "description": null,
    "theme": "winter",
    "startsAt": "2027-02-01T00:00:00.000Z",
    "endsAt": "2027-03-01T00:00:00.000Z"
  },
  "previous": { "id": "2027-01", "name": null, "state": "closing" }
}
```

## GET /v1/season/results

**Rights**: a signed-in player, always for themselves.

| Parameter | Rule |
|---|---|
| `before` | Optional. `nextBefore` of the page before |
| `locale` | As above |

Answer: `results`, at most 12, newest first, and `nextBefore`, or null on the last page. Only finalized seasons in which the player had XP are in the list.

| Field of a result | Type | Rule |
|---|---|---|
| `seasonId` | `YYYY-MM` | |
| `name` | string or null | As above |
| `level` | integer | 1 to 60 |
| `xp` | integer | At least 1 |
| `place` | integer or null | Null if the account was blocked at the closing |
| `nextMultiplier` | integer | Permille for the season after it |

```json
{
  "results": [
    { "seasonId": "2027-01", "name": null, "level": 21, "xp": 13600, "place": 14, "nextMultiplier": 1200 }
  ],
  "nextBefore": null
}
```

## Errors

| Status | Code | When |
|---|---|---|
| 400 | `invalid_request` | `before` is no season |
| 401 | `sign_in_required` | Results without a valid sign-in session |
| 503 | `unavailable` | PostgreSQL does not answer |

```json
{ "error": { "code": "sign_in_required", "message": "Sign in to read past seasons", "requestId": "5d5f3f0e-52c7-4c57-8f1b-0c8f6a0f2e33" } }
```

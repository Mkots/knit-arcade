# Contract: HTTP API of the Leaderboards

**Version** 1. **Sender** browser, through the [gateway](../../003-player-identity/contracts/gateway.md), and the web application while it renders. **Receiver** Platform API. **Rights**: everybody may read.
Only the player gets their own place. General rules are in the [registry](../../../docs/design/contracts.md#shared-rules), and errors have the [existing envelope](../../001-engineering-foundation/contracts/http-api.md).

Both answers have `Cache-Control: private, no-store`. No answer contains an identifier of an account.
Both requests take the shared optional parameter `locale`. It only decides the language of `alt`.

## GET /v1/leaderboards/season

| Parameter | Rule |
|---|---|
| `season` | `YYYY-MM`. Without it the current season |

| Field | Type | Rule |
|---|---|---|
| `season.id` | text | `YYYY-MM` |
| `season.state` | text | `running`, `provisional` or `final` |
| `season.endsAt` | instant | Start of the season after it |
| `entries` | list, up to 100 | Places from 1 without gaps |
| `own` | object or null | Null for a guest |
| `own.place` | integer or null | Null without a place |
| `own.neighbours` | list, up to 5 | The own entry with up to 2 before and 2 after it. Empty without a place and for a place up to 100. In a `final` season, a place behind 100 has only the own entry |

An entry:

| Field | Type | Rule |
|---|---|---|
| `place` | integer | At least 1 |
| `player` | object or null | `nickname`, `avatar`, `frame`. Both of these are null, or have a `name` and a `picture` with the shared form `{ url, width, height, alt }`, as in the profile of 004. `player` is null for a former player, only in a `final` season |
| `level`, `xp` | integer or null | Null together with `player` |
| `isOwn` | boolean | True for the entry of the reader |

## GET /v1/leaderboards/games/{gameId}

Always the current season.

| Parameter | Rule |
|---|---|
| `limit` | 1 to 50, without it 50 |

| Field | Type | Rule |
|---|---|---|
| `gameId`, `season.id`, `season.endsAt` | as above | |
| `entries` | list | `place`, `player`, `score`, `isOwn` |
| `own` | object or null | `place` and `score`, both null without a score. Null for a guest |

## Errors, time limits and repetition

| Status and code | When |
|---|---|
| 400 `invalid_request` | `limit` is out of range |
| 404 `not_found` | The season is malformed, in the future or before the platform. The game is unknown or not offered |
| 503 `unavailable` | The lasting data cannot be read |

A failure of the ephemeral store is no error of these requests. The caller waits 5 seconds, the section on the page of a game 10 seconds, as [game-catalog](../../005-game-catalog/spec.md) demands in FR-016. Reading has no effect and may be repeated.

## Examples

```http
GET /v1/leaderboards/season?season=2027-01
```

```json
{
  "season": { "id": "2027-01", "state": "running", "endsAt": "2027-02-01T00:00:00.000Z" },
  "entries": [
    {
      "place": 1,
      "player": { "nickname": "MossyOtter4821", 
        "avatar": { "name": "Button Fox", "picture": { "url": "https://assets.example/a1.webp", "width": 512, "height": 512, "alt": "A knitted fox with button eyes" } },
        "frame": { "name": "Plain Hem", "picture": { "url": "https://assets.example/f1.webp", "width": 512, "height": 512, "alt": "A plain knitted border" } } },
      "level": 19, "xp": 12000, "isOwn": false
    }
  ],
  "own": { "place": null, "neighbours": [] }
}
```

This player has no XP yet. A season that does not exist:

```http
GET /v1/leaderboards/season?season=2026-13
```

```json
{ "error": { "code": "not_found", "message": "The requested resource does not exist", "requestId": "5a0a7f0e-3f7b-4c55-8f0f-2d1f6f1b7c90" } }
```

with the status 404.

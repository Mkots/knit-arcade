# Contract: HTTP API of Progression

**Version** 1. **Sender** browser, through the [gateway](../../003-player-identity/contracts/gateway.md). **Receiver** Platform API. **Rights**: a signed-in player reads only their own
progress. General rules are in the [registry](../../../docs/design/contracts.md#shared-rules), and errors have the [existing envelope](../../001-engineering-foundation/contracts/http-api.md).

## GET /v1/progression

The only parameter is the shared optional `locale`. It decides the language of `name` and `alt`. The answer is for the season of the clock of the platform and has `Cache-Control: private, no-store`.

| Field | Type | Rule |
|---|---|---|
| `now` | instant | Clock of the platform, from which a browser counts to the end of the season |
| `season.id` | text | `YYYY-MM` |
| `season.endsAt` | instant | Start of the next season |
| `level` | integer | 1 to 60 |
| `xp` | integer | XP of the season, at least 0 |
| `levelXp` | integer | XP at which the present level began |
| `nextLevelXp` | integer or null | XP at which the next one begins. Null at level 60 |
| `levels` | list of 59 | Levels 2 to 60 in rising order |
| `levels[].level`, `.xp` | integer | Level, and the XP that it needs |
| `levels[].state` | text | `received` or `ahead` |
| `levels[].beads` | integer | 50 |
| `levels[].booster` | boolean | An XP booster belongs to it |
| `levels[].item` | object or null | `name`, `type` (`avatar`, `frame`, `background`), `image`, `compensated`. `image` has the shared form `{ url, width, height, alt }` |
| `sources` | list of 6 | One entry for each kind of source, also with 0 |
| `sources[].source`, `.xp` | text, integer | `session`, `active_day`, `quest`, `achievement_tier`, `tournament_participation`, `tournament_place` |

The sum of `sources[].xp` is `xp`. Unknown fields are ignored by the receiver.

**Errors**: 401 `sign_in_required`, 429 `rate_limited`, 503 `unavailable`.

**Time limit and repetition**: the web application waits 5 seconds. Reading has no effect and may be repeated at any time.

### Example

```http
GET /v1/progression
```

```json
{
  "now": "2027-01-10T09:30:00.000Z",
  "season": { "id": "2027-01", "endsAt": "2027-02-01T00:00:00.000Z" },
  "level": 5,
  "xp": 1250,
  "levelXp": 1100,
  "nextLevelXp": 1500,
  "levels": [
    { "level": 2, "xp": 200, "state": "received", "beads": 50, "booster": false, "item": null },
    {
      "level": 5, "xp": 1100, "state": "received", "beads": 50, "booster": true,
      "item": { "name": "Moss Frame", "type": "frame", "compensated": false,
        "image": { "url": "https://assets.example/moss.webp", "width": 512, "height": 512, "alt": "A frame of green moss stitch" } }
    },
    { "level": 6, "xp": 1500, "state": "ahead", "beads": 50, "booster": false, "item": null }
  ],
  "sources": [
    { "source": "session", "xp": 900 },
    { "source": "active_day", "xp": 150 },
    { "source": "quest", "xp": 200 },
    { "source": "achievement_tier", "xp": 0 },
    { "source": "tournament_participation", "xp": 0 },
    { "source": "tournament_place", "xp": 0 }
  ]
}
```

The list of levels is shortened here. A guest gets:

```json
{ "error": { "code": "sign_in_required", "message": "This needs a signed-in player", "requestId": "0b8f6a52-8f0e-4c0e-9d53-0f6a1c1d2e3f" } }
```

with the status 401.

## Part of the result of a session

`GET /v1/game-sessions/{id}` belongs to [007](../../007-game-sessions/contracts/http-api.md). For a settled session it contains `effects.progression`, whose form belongs here:

| Field | Type | Rule |
|---|---|---|
| `xp` | integer | XP of the session |
| `boosted` | boolean | A booster applied |
| `activeDayXp` | integer | 50 if it was the first settled one of its day, otherwise 0 |
| `levels` | list | The levels that this settlement reached, in rising order |
| `levels[].level`, `.beads`, `.booster` | integer, integer, boolean | As above |
| `levels[].item` | object or null | `name` with one text for each language, because the settlement is stored before anybody reads it, and `compensated` |

Example: `{ "xp": 112, "boosted": true, "activeDayXp": 0, "levels": [] }`. It is stored with the settlement and never changes.

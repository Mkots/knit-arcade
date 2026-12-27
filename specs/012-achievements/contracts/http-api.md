# Contract: Achievements over HTTP

**Version**: 1 | **Sender**: browser and server rendering of the web application, through the [gateway](../../003-player-identity/contracts/gateway.md) |
**Receiver**: Platform API

Errors use the [existing envelope](../../001-engineering-foundation/contracts/http-api.md). The shared codes and rules are in the [registry](../../../docs/design/contracts.md#shared-rules).

## GET /v1/achievements

**Rights**: everybody. With a sign-in session the answer has the values of this player. Nobody can ask for those of another one.

| Parameter | Rule |
|---|---|
| `locale` | Optional, `en` by default. An unknown one is answered like `en`. Texts come in this language, and each missing one in English |
| `gameId` | Optional. Only achievements that are limited to this game. An unknown game gives an empty list |
| `gameSessionId` | Optional, needs a sign-in session. Only entries with a tier that this session caused. A session of somebody else, or an unknown one, gives an empty list |

### Answer 200

`{ "achievements": [ … ] }`, open ones first by `sortOrder` and then by title, then ended ones by their end, latest first. A seasonal achievement appears once for the present season and once for each past one with a tier.

| Field | Meaning |
|---|---|
| `id` | Identifier of the achievement |
| `state` | `open` or `ended` |
| `title`, `description` | Text in the language of the request |
| `picture` | `url`, `width`, `height` and `alt`, or null |
| `metric`, `gameId`, `minimumPerformance` | The condition. The page forms its sentence from it |
| `period` | `{ "kind": "permanent" }`, `{ "kind": "season", "seasonId", "endsAt" }` or `{ "kind": "window", "startsAt", "endsAt" }` |
| `countsFrom` | Instant. A window that has not started yet has its start here |
| `value` | Whole number, or null for a guest |
| `tiers` | Always three: `tier`, `threshold`, `reward` with `stitches`, `loyaltyBoosters` and `xp`, and `unlockedAt` as an instant or null |

A withdrawn achievement only appears for a player with a tier in it, as `ended`.

```json
{
  "achievements": [
    {
      "id": "0190f3c2-7b1e-7cc0-8a55-3f1a5d1e0001",
      "state": "open",
      "title": "Warming Up",
      "description": "Finish paid sessions of any game.",
      "picture": null,
      "metric": "settled_sessions",
      "gameId": null,
      "minimumPerformance": null,
      "period": { "kind": "permanent" },
      "countsFrom": "2027-01-04T09:00:00.000Z",
      "value": 37,
      "tiers": [
        { "tier": "bronze", "threshold": 10, "reward": { "stitches": 100, "loyaltyBoosters": 0, "xp": 100 }, "unlockedAt": "2027-01-06T18:22:10.000Z" },
        { "tier": "silver", "threshold": 100, "reward": { "stitches": 300, "loyaltyBoosters": 0, "xp": 250 }, "unlockedAt": null },
        { "tier": "gold", "threshold": 500, "reward": { "stitches": 1000, "loyaltyBoosters": 1, "xp": 500 }, "unlockedAt": null }
      ]
    }
  ]
}
```

### Errors

| Status | Code | When |
|---|---|---|
| 400 | `invalid_request` | A parameter has the wrong form |
| 401 | `sign_in_required` | `gameSessionId` without a valid sign-in session |
| 503 | `unavailable` | PostgreSQL does not answer |

```json
{ "error": { "code": "sign_in_required", "message": "This request needs a signed-in player", "requestId": "8f6f0c0e-5d8c-4a39-9a43-0b8a3c1f7e11" } }
```

### Caching, time limit and repetition

- `Cache-Control: private, no-store` on every answer, also for a guest. Only the web server keeps pages for guests, by the rules of the [lobby content](../../024-lobby-content/spec.md).
- The web application waits at most 10 seconds and then shows the section as unavailable. The request has no effect and may be repeated.
- After a settlement the page of the game asks with `gameSessionId` by the shared schedule of [game-integration](../../006-game-integration/plan.md): after 1, 2, 4, 6 and 9 seconds. Each answer has all entries of this session so far.
- There is no request that changes an achievement. Definitions arrive through the [contract for publications](../../023-content-management/contracts/publications.md) with the document of the [data model](../data-model.md#definition-document).

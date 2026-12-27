# Contract: Saved Games, HTTP

**Sender**: the page of the platform, through the [same-origin gateway](../../003-player-identity/contracts/gateway.md). **Receiver**: the Platform API. **Version**: 1.
**Rights**: the signed-in player, for their own documents. A game never calls this contract. It uses [`storage.load` and `storage.save`](../../006-game-integration/contracts/game-protocol-methods.md).

## Requests

| Request | Success | Errors besides the [common ones](../../../docs/design/contracts.md#shared-rules) |
|---|---|---|
| `GET /v1/game-storage` | 200, list of saved games, also of retired ones | none |
| `GET /v1/game-storage/{gameId}` | 200, document or none | 404 `not_found` |
| `PUT /v1/game-storage/{gameId}` | 200, new revision | 404 `not_found`, 409 `storage_conflict`, 409 `storage_format_outdated`, 413 `storage_too_large`, 429 `rate_limited` |
| `DELETE /v1/game-storage/{gameId}` | 204, also if there is none | 404 `not_found` for a game that the platform does not know |

All of them answer 401 `sign_in_required` without a sign-in session and 403 `account_blocked` for a blocked account if they change something. A block ends all sign-in sessions, so a blocked player usually gets 401. `GET` and `PUT` of one game answer `not_found` unless the game is published or hidden and has the capability
`storage`. `DELETE` works for every game that the catalog knows.

## Fields

`PUT`:

| Field | Rule |
|---|---|
| `document` | JSON object. At most 65 536 bytes as UTF-8 without optional white space. At most 32 levels, where the object itself is level 1 |
| `formatVersion` | Integer from 1 to 1 000 000, not lower than the stored one |
| `expectedRevision` | Integer from 0. The revision of the last load, save or conflict |

Saved document, in the answer of `GET` and as `details.current` in the error of a conflict:

| Field | Rule |
|---|---|
| `revision` | Integer from 0. It is above 0 without a document after a deletion |
| `formatVersion`, `document`, `savedAt` | All set, or all null without a document |

`GET /v1/game-storage` takes the optional parameter `locale` for the titles, by the [shared rules](../../../docs/design/contracts.md#shared-rules). It returns `savedGames`, newest first, with `gameId`, `title`, `sizeBytes` and `savedAt`. There is no paging, because a player has at most one entry for each game.

## Rules

- **Order of the checks**: sign-in, game, rate, shape and size, conflict, format version.
- **Repetition**: a save may be repeated without a key. If the stored revision is `expectedRevision + 1` and format version and content are equal, the answer is the first one again. The page may repeat after 1, 2 and 4 seconds.
- **Rate**: a bucket with 5 places for each account and game, refilled with one every 2 seconds. Each `PUT` that reaches the check takes one, also a conflict or a repetition. 429 has the header `Retry-After` in seconds, rounded up.
- **Body**: at most 128 KB as sent, because white space and escapes do not count for the limit of the document. A larger body gets 413 `invalid_request` from the gateway and 413 `storage_too_large` from the Platform API. The page treats both as `storage_too_large`.
- **Time limit**: 5 seconds. **Cache**: every answer has `Cache-Control: private, no-store`.
- Deleting is not repeated by itself. It raises the revision only if there was a document.

## Examples

Success:

```http
PUT /v1/game-storage/dungeon-run
{ "document": { "runs": 4, "deepestFloor": 3 }, "formatVersion": 2, "expectedRevision": 6 }

200
{ "revision": 7, "savedAt": "2026-12-27T10:15:00.000Z" }
```

Failure, because another device saved first:

```http
PUT /v1/game-storage/dungeon-run
{ "document": { "runs": 5, "deepestFloor": 3 }, "formatVersion": 2, "expectedRevision": 6 }

409
{
  "error": {
    "code": "storage_conflict", "message": "The document has another revision", "requestId": "…",
    "details": { "current": { "revision": 7, "formatVersion": 2, "document": { "runs": 4, "deepestFloor": 3 }, "savedAt": "2026-12-27T10:15:00.000Z" } }
  }
}
```

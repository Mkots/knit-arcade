# Contract: HTTP API of the Profile

**Owner**: player-profile. **Version**: 1, under `/v1`. **Sender**: the web application on behalf of the browser, through the
[gateway](../../003-player-identity/contracts/gateway.md). **Receiver**: Platform API.

[Shared rules](../../../docs/design/contracts.md#shared-rules) and the [error envelope](../../001-engineering-foundation/contracts/http-api.md) apply. The schemas
are in `packages/contracts/src/player-profile.ts`. Every answer is `private, no-store`, and the query parameter `locale` chooses the language, both as in the shared rules. A block therefore works at the next request.

| Request | Right | Purpose |
|---|---|---|
| `GET /v1/players/{nickname}?tournamentPage=1` | everybody | Public profile |
| `GET /v1/profile` | player | Own appearance and everything to choose from |
| `PUT /v1/profile/appearance` | player | Store an appearance |

`?locale=en` is allowed in both `GET` requests. Names, titles and `alt` are in this language, or in English without a translation.

Limits: 2 seconds for each part of a profile, 5 seconds for a request. A `GET` can be repeated at any time. The `PUT` states the whole appearance, so its repetition has the same
effect and it needs no `Idempotency-Key`.

## Picture and item

| Field | Rule |
|---|---|
| `picture` | `{ url, width, height, alt }` with the complete public address. `alt` is never empty |
| `cosmetic` | `{ name, picture }`. The public profile has no identifiers of items |

## Public profile

`GET /v1/players/{nickname}`. Upper and lower case do not matter. `tournamentPage` is an integer from 1 to 5, 1 without it.

| Field | Rule |
|---|---|
| `nickname` | Stored spelling |
| `appearance` | `{ avatar, frame, background }`, each a `cosmetic`, or null while the items cannot be read. The page then shows neutral pictures |
| `registeredIn` | `YYYY-MM` |
| `level` | Part with `{ season: { id, name }, level }` |
| `games` | Part with a list of `{ gameId, title, offered, sessions, bestScore, bestPerformance }`. `gameId` is only there when `offered` is true, for the link |
| `tournaments` | Part with `{ page, pages, entries }`. An entry is `{ name, games, place, participants, endedOn }`: `games` are titles, `endedOn` is `YYYY-MM-DD` |
| `achievements` | Part with a list of `{ title, tier }`, `tier` is `bronze`, `silver` or `gold` |

A **part** is `{ "status": "available", "data": … }` or `{ "status": "unavailable" }`. An empty list is available. A page beyond the last one has no entries. If the
account itself cannot be read, the whole request fails with 503 `unavailable`.

```json
{
  "nickname": "WoollyFox0042",
  "appearance": {
    "avatar": { "name": "Button Fox", "picture": { "url": "https://knit-arcade.win/items/button-fox.webp", "alt": "A knitted fox with button eyes", "width": 512, "height": 512 } },
    "frame": { "name": "Plain Hem", "picture": { "url": "https://knit-arcade.win/items/plain-hem.webp", "alt": "A plain knitted border", "width": 512, "height": 512 } },
    "background": { "name": "Linen Room", "picture": { "url": "https://knit-arcade.win/items/linen-room.webp", "alt": "A bright room with linen curtains", "width": 1500, "height": 500 } }
  },
  "registeredIn": "2026-11",
  "level": { "status": "available", "data": { "season": { "id": "2026-12", "name": "December 2026" }, "level": 7 } },
  "games": { "status": "available", "data": [
    { "gameId": "meteor-rush", "title": "Meteor Rush", "offered": true, "sessions": 12, "bestScore": 1800, "bestPerformance": 750 }
  ] },
  "tournaments": { "status": "available", "data": { "page": 1, "pages": 1, "entries": [
    { "name": "Winter Weekend", "games": ["Meteor Rush", "Memory Grid"], "place": 1, "participants": 4, "endedOn": "2026-12-26" }
  ] } },
  "achievements": { "status": "unavailable" }
}
```

Unknown, blocked, deleted, or no possible nickname: status 404. Only `requestId` differs between the four.

```json
{ "error": { "code": "not_found", "message": "The requested resource does not exist", "requestId": "…" } }
```

| Status | Code | When |
|---|---|---|
| 400 | `invalid_request` | `tournamentPage` is not an integer from 1 to 5 |
| 404 | `not_found` | See above |
| 503 | `unavailable` | The account cannot be read |

## Own profile

`GET /v1/profile` returns `nickname`, `appearance` as `{ avatarId, frameId, backgroundId }`, and `items`: a list of `{ id, type, name, rarity, starter, picture }` with the
owned items and the starter set, by type and name.

Errors: 401 `sign_in_required`, 403 `account_blocked`, 503 `unavailable`. For 401 the page shows the explanation for guests.

## Storing an appearance

`PUT /v1/profile/appearance`. All three fields are required.

```json
{ "avatarId": "00000000-0000-7000-8015-000000000001", "frameId": "00000000-0000-7000-8015-000000000004", "backgroundId": "00000000-0000-7000-8015-000000000005" }
```

Success: 200 with the same three fields.

| Status | Code | `details` | When |
|---|---|---|---|
| 400 | `invalid_request` | | A field is missing or no UUID |
| 401 | `sign_in_required` | | No session |
| 403 | `account_blocked` | | The account is blocked |
| 409 | `item_not_owned` | `{ place }` | The item is not owned or does not exist. Both look the same |
| 409 | `item_type_mismatch` | `{ place }` | The item is owned and has another type |

`place` is `avatar`, `frame` or `background`: the first wrong one in this order. `details` is an optional addition to the error envelope.

```json
{ "error": { "code": "item_not_owned", "message": "The player does not own this item", "requestId": "…", "details": { "place": "frame" } } }
```

## Functions for other modules

`publicPlayers(tx, accountIds, locale)` takes 1 to 100 identifiers and returns a map from the identifier to `{ nickname, avatar, frame }`, both a `cosmetic`. Blocked and deleted accounts are missing. More
than 100 identifiers are a defect of the caller and throw. The identifiers stay inside of the Platform API.

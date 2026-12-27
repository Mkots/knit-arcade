# Contract Registry

Every interface between two parts or two features, with its owner. The linked document has the payloads, errors, time limits, retries and examples. Consumers link to it
and never repeat it.

> **State**: designed, not built, except for the lines marked as existing.

## Between processes

| Contract | Version | From → to | Owner | Rights |
|---|---|---|---|---|
| [Game protocol](../../specs/001-engineering-foundation/contracts/game-protocol.md), existing: envelope, handshake | 1 | Game client ↔ page | 001 | Origin and window of the frame |
| [Methods for games](../../specs/006-game-integration/contracts/game-protocol-methods.md) | 1, additive | Game client ↔ page | 006 | Capability for each group of methods |
| [Play protocol](../../specs/022-game-server/contracts/play-protocol.md), WebSocket `/v1/play` | 1 | Page ↔ Game Server | 022 | Ticket for paid sessions, origin for all |
| [Game module](../../specs/022-game-server/contracts/game-module.md) | 1 | Game Server ↔ game module | 022 | In-process |
| [Tickets](../../specs/007-game-sessions/contracts/tickets.md), signed with Ed25519 | 1 | Platform API → browser → Game Server | 007 | Public key at the Game Server |
| [Session reports](../../specs/007-game-sessions/contracts/session-reports.md), `/internal/v1/game-sessions` | 1 | Game Server → Platform API | 007 | Service credential `game-server` |
| [Publications and definitions](../../specs/023-content-management/contracts/publications.md), `/internal/v1/definitions`, `/internal/v1/content` | 1 | CMS → Platform API | 023 | Signed assertion with administrator and permissions |
| Documents of the kinds of definitions, such as [games and categories](../../specs/005-game-catalog/contracts/definitions.md) | 1 | CMS → Platform API | The owner of the [kind](foundations.md#definitions-from-the-cms), in its contract or data model | As publications |
| [Administrative commands and queries](../../specs/023-content-management/contracts/admin-api.md), `/internal/v1/admin` | 1 | CMS → Platform API | 023 | The same |
| [Same-origin gateway](../../specs/003-player-identity/contracts/gateway.md), `/api` of the web application | 1 | Browser → web → Platform API | 003 | Cookie of the sign-in session, origin check |

## HTTP of the Platform API for browsers

All paths start with `/v1`. Errors use the [existing envelope](../../specs/001-engineering-foundation/contracts/http-api.md) and stable codes. A request that moves value or creates something
needs the header `Idempotency-Key`.

| Group | Paths | Owner |
|---|---|---|
| Account | `/auth/register`, `/auth/sign-in`, `/auth/sign-out`, `/auth/password-reset`, `/auth/password-reset/confirm`, `/auth/email/confirm`, `/account`, `/account/password`, `/account/email`, `/account/email/verification`, `/account/export`, `/account/delete` | 003 |
| Profile | `/profile`, `/profile/appearance`, `/players/{nickname}` | 004 |
| Catalog, with its categories | `/games`, `/games/{gameId}` | 005 |
| Game sessions | `/game-sessions`, `/game-sessions/{id}`, `/game-sessions/{id}/ticket`, `/game-sessions/{id}/continues`, `/game-sessions/{id}/cancel` | 007 |
| Wallet | `/wallet`, `/wallet/transactions`, `/wallet/refill` | 008 |
| Loyalty | `/loyalty`, `/loyalty/grants` | 009 |
| Exchange | `/exchange`, `/exchange/quote` | 010 |
| Progression | `/progression` | 011 |
| Achievements | `/achievements` | 012 |
| Quests | `/quests`, `/quests/{id}/replace` | 013 |
| Calendar and boosters | `/calendar`, `/calendar/{day}/claim`, `/calendar/{day}/buy-back`, `/boosters` | 014 |
| Shop and inventory | `/shop`, `/shop/{itemId}/purchase`, `/inventory` | 015 |
| Rankings | `/leaderboards/season`, `/leaderboards/games/{gameId}` | 016 |
| Saved games | `/game-storage`, `/game-storage/{gameId}` | 017 |
| Tournaments | `/tournaments`, `/tournaments/{id}`, `/tournaments/{id}/entry` | 021 |
| Lobby, pages, notice and contact, preview of a draft | `/lobby`, `/pages/{slug}`, `/site`, `/preview` | 024 |
| Season | `/season`, `/season/results` | 026 |
| Field metrics | `/web-vitals` | 028 |

## Inside of the Platform API

[Functions between modules](foundations.md#functions-between-modules), [participants](foundations.md#transactions) and [events](foundations.md#events). The names there are binding. Payloads are in the
contract or the data model of the owner.

## Shared rules

| Rule | Value |
|---|---|
| Pictures | A definition carries `path` in the bucket of published media. An answer for browsers carries `{ url, width, height, alt }` with the complete public address, and `small` with `{ url, width, height }` if there is a version for small screens |
| Language | Optional query parameter `locale`, by default and for an unknown value `en`. The address of the page decides, `Accept-Language` is never used |
| Cache | `private, no-store` on every answer of the Platform API to the web server. Only pages for guests are cached, by the rules of 024 |
| Place of a reason in a definition | Names and positions from 0, separated by dots, such as `items.1.itemId` |
| Details of an error | Optional field `details` in the envelope, described by the owner of the code |
| Unknown fields | Ignored by the receiver, except in definitions, where they are refused |
| Change that adds | Same version |
| Change that removes, renames or changes a meaning | New version. The old one is supported until no deployed part uses it |
| Time limit of a request between processes | 5 seconds, then the caller repeats with the same key |
| Repetition | After 1, 2, 4, 8, 16 and then every 30 seconds, with up to 20 % random delay. Only for requests with a key or without an effect |
| Repeated key, same content | The outcome of the first request without a second effect, status 200, header `Idempotent-Replay: true`. The owner says which fields have their present value |
| Repeated key, other content | 409 `idempotency_conflict` |
| Common errors | 400 `invalid_request`, 401 `sign_in_required`, 403 `forbidden`, 403 `account_blocked`, 404 `not_found`, 409 `idempotency_conflict`, 409 `insufficient_balance`, 429 `rate_limited`, 503 `unavailable`, 503 `part_closed` |

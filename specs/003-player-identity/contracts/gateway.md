# Contract: Same-Origin Gateway

**Version 1.** Designed, not implemented.

| | |
|---|---|
| Sender | A page of the platform in the browser |
| Receiver | `apps/web`, which passes the request on to `apps/api` |
| Address | `https://knit-arcade.win/api/v1/…` becomes `/v1/…` of the Platform API |
| Rights | Cookie of the sign-in session, exact origin for every request that changes something |

The gateway has no business rule. It knows no path below `/v1`, does not read bodies, and does not repeat requests.

## From the browser to the web application

| Part | Rule |
|---|---|
| Path | `/api/v1/` and then letters, digits and `-`, `_`, `~`, `.`, `%`, `/`. After decoding, a segment `.` or `..`, an empty segment, a backslash or a coded slash is refused. Anything else below `/api/`, such as `/api/internal/v1/admin`, is `not_found` |
| Method | `GET`, `HEAD`, `POST`, `PUT`, `PATCH`, `DELETE`. Others: 405 |
| `Origin` | Required for every method except `GET` and `HEAD`, and equal to `WEB_ORIGIN`, character by character. Missing, `null` or other: 403 `forbidden`. A `GET` or `HEAD` never spends or decides anything for the player and is safe to repeat. It may store what is due anyway, such as the quests of a day |
| `Cookie` | Only `__Host-knit_session` is read |
| `Idempotency-Key`, `Content-Type`, `Accept` | Passed on. No other header of the browser is, in particular not `Authorization`, `x-forwarded-for`, `x-client-address`, `x-gateway-key`, `x-preview-token` |
| Body | At most 128 KB, otherwise 413 `invalid_request` |

## From the web application to the Platform API

| Header | Content |
|---|---|
| `x-gateway-key` | The shared credential `GATEWAY_KEY`. The Platform API answers `/v1` with 404 `not_found` without it, before it reads anything else. It accepts two values, so that the key can be changed without an interruption |
| `authorization` | `Bearer <token>`, only if the cookie is there and has the form of a token: 43 characters of base64url |
| `x-client-address` | The address of the visitor: the last entry of `x-forwarded-for`, which the proxy in front of the web application writes. In development, the address of the connection |

The address of the Platform API for this is `API_INTERNAL_URL`, inside of the server. The name `api.knit-arcade.win` keeps serving `/health` only.

**Time limit**: 5 seconds, and 30 seconds for `/v1/account/export`. After it, or without a connection, the answer is 503 `unavailable` in the
[common envelope](../../001-engineering-foundation/contracts/http-api.md), with an own `requestId`. The gateway does not repeat. The page repeats a
request with an `Idempotency-Key` or without an effect as the [shared rules](../../../docs/design/contracts.md#shared-rules) say.

## From the Platform API back to the browser

Status, body, `content-type`, `content-disposition`, `retry-after`, `idempotent-replay` and `x-request-id` are passed on. Every
answer gets `cache-control: private, no-store`, whatever the Platform API sent. Two headers are for the gateway only and are
removed:

| Header | Effect |
|---|---|
| `x-session-start: <token>` | Sets the cookie |
| `x-session-end: 1` | Removes the cookie. Sent only in the answer to a sign-out, a reset of the password and a deletion |

```text
Set-Cookie: __Host-knit_session=<token>; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=7776000
```

`Max-Age` is the longest duration of 90 days. The Platform API alone decides whether a session is still valid. The prefix `__Host-` makes browsers
refuse the cookie with a `Domain`, so no origin of a game gets it.

A token that is not valid (any more) makes the request one of a guest and leaves the cookie as it is. Otherwise the late answer to a request with the old token could remove
the cookie of a sign-in in another tab. An old cookie does no harm: the next sign-in replaces it, and the browser drops it after 90 days.

## Rendering on the server

Loaders on the server use the same function with the cookie of the request for the page, and may only send `GET`. They never change
the cookie. The loader of a preview may add the header `x-preview-token` with the token from the address of its page. A page that was rendered for a player is never stored by a cache.

## Errors

| Status | Code | When |
|---|---|---|
| 403 | `forbidden` | Origin missing or not the platform |
| 404 | `not_found` | Path outside of `/v1` |
| 405 | `invalid_request` | Other method |
| 413 | `invalid_request` | Body too large |
| 503 | `unavailable` | Platform API not reachable or too slow |

## Examples

Successful:

```http
POST /api/v1/auth/sign-out HTTP/1.1
Host: knit-arcade.win
Origin: https://knit-arcade.win
Cookie: __Host-knit_session=3q2-7wAAexampleexampleexampleexampleexample
Content-Type: application/json

{ "everywhere": false }
```

```http
HTTP/1.1 204 No Content
Set-Cookie: __Host-knit_session=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0
Cache-Control: private, no-store
```

Failing, because the page belongs to the origin of a game. The Platform API gets no request:

```http
POST /api/v1/auth/sign-out HTTP/1.1
Host: knit-arcade.win
Origin: https://sandbox.knit-arcade.win
```

```http
HTTP/1.1 403 Forbidden

{ "error": { "code": "forbidden", "message": "The origin is not allowed", "requestId": "0197a0b4-7c1e-7c55-9c0d-1f2a3b4c5d6e" } }
```

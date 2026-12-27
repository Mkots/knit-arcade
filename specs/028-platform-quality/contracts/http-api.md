# Contract: Field Metrics

| | |
|---|---|
| **Sender, receiver** | Page in the browser → web application (`/api/v1/web-vitals`) → Platform API (`POST /v1/web-vitals`) |
| **Version** | 1, in the path |
| **Owner** | platform-quality (028) |
| **Rights** | None needed. The [gateway](../../003-player-identity/contracts/gateway.md) checks the origin. The Platform API answers only with the `GATEWAY_KEY` of the web application, and ignores a sign-in session if one arrives |
| **State** | Designed, not built |

The schema and the ranges will live in `packages/contracts/src/web-vitals.ts`. The page, the Platform API and the report use them.

## Request

Header `Content-Type: application/json`. The body has at most 4096 bytes. It needs no `Idempotency-Key`, because it moves no value and creates nothing for a player.

| Field | Rule |
|---|---|
| `pageType` | `lobby`, `game`, `player`, `tournament`, `editorial` or `play`. `player` stands for profile, rankings, season, loyalty, sessions, progress, shop, wallet, account and all other pages |
| `device` | `phone` if the window was narrower than 768 pixels when the page was loaded, otherwise `desktop` |
| `metrics` | 1 to 3 objects with `name` and `value`. No name twice |
| `metrics[].name` | `lcp`, `inp` or `cls` |
| `metrics[].value` | Number from 0. `lcp` and `inp` in milliseconds up to 600 000, `cls` without a unit up to 100 |

Unknown fields are ignored and not stored.

## Answers

| Status | Code | When |
|---|---|---|
| 204 | | Counted. No body |
| 400 | `invalid_request` | Not JSON, a rule above is broken, or more than 4096 bytes |
| 403 | `forbidden` | The gateway does not know the origin |
| 429 | `rate_limited` | More than 60 messages from one network address within a minute, by `x-client-address` of the gateway |
| 503 | `unavailable` | The database does not answer |

Errors use the [common envelope](../../001-engineering-foundation/contracts/http-api.md).

## Rules

- The page collects the values and sends them together when it is hidden for the first time. A value that becomes known later is sent at the next time the page is hidden. Each measure is
  sent once for a loaded document.
- A measure that the browser does not support, or that has no value, is left out. A visit without an interaction has no `inp`. A message without any measure is not sent.
- The page does not wait for the answer, does not repeat a message, and shows nothing about it. A lost message is lost.
- The Platform API counts at most 60 messages of one network address in a minute. Address and counter are only in the memory of the process and are gone after the minute.
- Nothing about the sender is stored or logged with a value.
- The time limit in the Platform API is 2 seconds. After that it answers 503.

## Successful example

```http
POST /api/v1/web-vitals
Content-Type: application/json

{"pageType":"lobby","device":"phone","metrics":[{"name":"lcp","value":1830},{"name":"cls","value":0.02}]}

204 No Content
```

## Failing example

```http
POST /api/v1/web-vitals
Content-Type: application/json

{"pageType":"/players/WarmOtter0042","device":"phone","metrics":[{"name":"lcp","value":1830}]}

400 Bad Request
{"error":{"code":"invalid_request","message":"pageType is unknown","requestId":"01J…"}}
```

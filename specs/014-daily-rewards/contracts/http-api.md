# Contract: HTTP API of the Calendar and the Boosters

Version 1, all paths under `/v1`. Schemas are in `packages/contracts/src/daily-rewards.ts`.

| | |
|---|---|
| **Sender** | Browser and server of the web application, through the [gateway](../../003-player-identity/contracts/gateway.md) |
| **Receiver** | Platform API |
| **Rights** | A signed-in player, only for the own calendar |
| **Time limit** | The page shows an error after 10 seconds |
| **Errors** | The [envelope](../../001-engineering-foundation/contracts/http-api.md), and the common codes of the [registry](../../../docs/design/contracts.md#shared-rules) |

## `GET /v1/calendar`

The current month. May be repeated at any time. The answer has `Cache-Control: private, no-store`.

| Query parameter | Rule |
|---|---|
| `locale` | Optional language of the texts. Without it and for an unknown value `en`. `Accept-Language` is never used |

| Field | Meaning |
|---|---|
| `now` | Instant of the backend, so that the page can count down without trusting the clock of the device |
| `month`, `today` | `YYYY-MM`, `YYYY-MM-DD` |
| `dayEndsAt`, `monthEndsAt` | Excluded ends of the current day and month |
| `stitchBalance` | Stitches of the player |
| `theme` | `title`, `description` and `picture`, or null. The page then shows the default. A text without this language is in English |
| `days[]` | One entry for each day that exists, in order |
| `days[].day` | `YYYY-MM-DD` |
| `days[].reward` | `stitches`, and `booster`: `xp`, `loyalty` or null |
| `days[].state` | `claimed`, `bought_back`, `available`, `missed`, `upcoming` or `before_registration` |
| `days[].price` | Stitches for `missed`, otherwise null |
| `days[].text`, `days[].picture` | From the theme, or null |

A picture is `{ url, width, height, alt }` with the complete public address. `alt` is always null here, because the pictures are decoration.

```json
{ "now": "2027-01-10T09:30:00.000Z", "month": "2027-01", "today": "2027-01-10", "dayEndsAt": "2027-01-11T00:00:00.000Z",
  "monthEndsAt": "2027-02-01T00:00:00.000Z", "stitchBalance": 400, "theme": null,
  "days": [{ "day": "2027-01-07", "reward": { "stitches": 68, "booster": "xp" }, "state": "missed", "price": 336, "text": null, "picture": null }] }
```

The example shows one of the 31 days.

## `POST /v1/calendar/{day}/claim` and `POST /v1/calendar/{day}/buy-back`

`day` is `YYYY-MM-DD`. The header `Idempotency-Key` is required, and there is no body.

| Answer | Fields |
|---|---|
| 201, or 200 with `Idempotent-Replay: true` for a repetition | `day`, `way` (`claimed` or `bought_back`), `price` (null for a claim), `reward` with `stitches` and `booster` (null, or `kind`, `startsAt`, `endsAt`) |

| Status and code | When | What the page does |
|---|---|---|
| 400 `invalid_request` | The day does not exist, or the key is missing or no UUID | Shows a general error |
| 401 `sign_in_required`, 403 `account_blocked` | No sign-in session, or a blocked account | Leads to the sign-in |
| 409 `already_received` | The reward of the day was received with another key | Loads the calendar again and says so |
| 409 `day_not_available` | Claim: the day is not the current one. Buy-back: the day is not a missed one of this month | Loads the calendar again and says so |
| 409 `insufficient_balance` | Buy-back: fewer stitches than the price | Names the missing stitches |
| 409 `idempotency_conflict` | The key belongs to another day or way | Shows a general error |
| 503 `unavailable` | A store does not answer | Offers to try again with the same key |

The checks run in this order: input, account, repeated key, received day, available day, balance. Only a success is stored under the key. A refusal has no effect, so the same key is
checked again when it is repeated.

**Retries.** Without an answer, the page repeats the request with the same key. The key belongs to one press of the button.

Successful:

```http
POST /v1/calendar/2027-01-07/buy-back
Idempotency-Key: 0199d2b0-6666-7000-8000-000000000006
```

```json
{ "day": "2027-01-07", "way": "bought_back", "price": 336,
  "reward": { "stitches": 68, "booster": { "kind": "xp", "startsAt": "2027-01-10T09:31:00.000Z", "endsAt": "2027-01-11T09:31:00.000Z" } } }
```

Failing, with status 409:

```json
{ "error": { "code": "insufficient_balance", "message": "Not enough stitches", "requestId": "0b7d8a52-5f0e-4c53-8f57-0d2b6c1b8a10" } }
```

## `GET /v1/boosters`

| Field | Meaning |
|---|---|
| `now` | Instant of the backend |
| `permille` | 1500, the strength of every booster |
| `xp`, `loyalty` | `{ "endsAt": … }` with the end of the last booster of the kind, or null if none is active |

A booster of a kind that waits always follows an active one, so one end is enough.

```json
{ "now": "2027-01-10T09:32:00.000Z", "permille": 1500, "xp": { "endsAt": "2027-01-11T09:31:00.000Z" }, "loyalty": null }
```

Without a sign-in session, the answer has status 401 and the code `sign_in_required`.

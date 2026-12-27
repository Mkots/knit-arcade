# Contract: Loyalty over HTTP

**Sender**: the page `/loyalty`, through the [gateway](../../003-player-identity/contracts/gateway.md). **Receiver**: Platform API. **Version**: 1, paths below `/v1`.

**Rights**: a signed-in player, always for themselves. No parameter names an account. Answers have `Cache-Control: private, no-store`. The [shared rules](../../../docs/design/contracts.md#shared-rules) and
the [error envelope](../../001-engineering-foundation/contracts/http-api.md) apply. The answers contain no texts, so there is no parameter `locale`. Both requests only read, so a repetition needs no key. The web application waits 5 seconds, repeats a failed request once,
and then shows the error with a button.

## GET /v1/loyalty

| Field | Type | Rule |
|---|---|---|
| `now` | instant | Clock of the platform |
| `multiplier.seasonId` | `YYYY-MM` | Running season |
| `multiplier.permille` | integer | 1000 to 1500 |
| `multiplier.final` | boolean | False while the season before is being closed |
| `multiplier.basedOn` | object or null | `seasonId` and `level` of the result it follows from. Null without a result |
| `activeDay.day` | `YYYY-MM-DD` | Today in UTC |
| `activeDay.granted` | boolean | Whether the active day of today was granted |
| `forecast.status` | `available` or `unavailable` | `unavailable` has no other field |
| `forecast.level` | integer | 1 to 60 |
| `forecast.permille` | integer | Multiplier of this level |
| `forecast.largest` | boolean | True if no higher multiplier exists, so from level 51 on |

The balance of stitches comes from `GET /v1/wallet`, and the booster with its end from `GET /v1/boosters`.

```json
{
  "now": "2027-02-14T10:00:00.000Z",
  "multiplier": { "seasonId": "2027-02", "permille": 1100, "final": true, "basedOn": { "seasonId": "2027-01", "level": 11 } },
  "activeDay": { "day": "2027-02-14", "granted": false },
  "forecast": { "status": "available", "level": 21, "permille": 1200, "largest": false }
}
```

## GET /v1/loyalty/grants

| Parameter | Rule |
|---|---|
| `after` | Optional. `nextAfter` of the page before |

Answer: `grants`, at most 20, newest first, and `nextAfter`, or null on the last page.

| Field of a grant | Type | Rule |
|---|---|---|
| `id` | UUID | |
| `cause` | `session`, `active_day` or `tournament_entry` | The page has the words |
| `referenceId` | UUID | Session or tournament |
| `decidedAt` | instant | |
| `base`, `multiplier`, `booster`, `amount` | integer | `amount = floor(base × multiplier × booster / 1 000 000)` |
| `provisional` | boolean | |
| `correction` | object or null | `multiplier` and `amount`. Null while provisional and for a grant that was final from the start |

```json
{
  "grants": [
    {
      "id": "01943c5e-7a10-7c3e-9a55-0f6b2f1f4d01",
      "cause": "session",
      "referenceId": "01943c5d-02b1-7f20-8d11-6a1c0f9e7b02",
      "decidedAt": "2027-02-01T00:03:12.000Z",
      "base": 75,
      "multiplier": 1000,
      "booster": 1500,
      "amount": 112,
      "provisional": false,
      "correction": { "multiplier": 1100, "amount": 11 }
    }
  ],
  "nextAfter": null
}
```

## Part of a session

`GET /v1/game-sessions/{id}` belongs to [007](../../007-game-sessions/contracts/http-api.md). For a settled session it contains `effects.loyalty`, whose form belongs here:

| Field | Type | Rule |
|---|---|---|
| `stitches` | integer | Above 0. For the spend alone, without the active day |
| `activeDayStitches` | integer | For the active day. 0 if another session of this day already granted it |
| `provisional` | boolean | True if the multiplier was not final at the settlement. It applies to both amounts |

These are the amounts at the settlement, and they never change. A later correction is only shown at the grant in `/v1/loyalty/grants`.

```json
{ "stitches": 112, "activeDayStitches": 50, "provisional": true }
```

## Errors

| Status | Code | When |
|---|---|---|
| 400 | `invalid_request` | `after` is no UUID |
| 401 | `sign_in_required` | No valid sign-in session |
| 503 | `unavailable` | PostgreSQL does not answer |

```json
{ "error": { "code": "sign_in_required", "message": "Sign in to read loyalty data", "requestId": "0b9c1c52-3d5e-4a43-9f0a-1f6c1f1b7a11" } }
```

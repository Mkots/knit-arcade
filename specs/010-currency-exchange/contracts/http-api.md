# Contract: HTTP API of the Exchange

**Version**: 1 | **Sender**: browser, through the [gateway](../../003-player-identity/contracts/gateway.md) | **Receiver**: Platform API

The schemas are planned in `packages/contracts/src/exchange.ts`. Common errors are in the [contract registry](../../../docs/design/contracts.md#shared-rules). Every request needs a
signed-in player and only reaches their own wallet. Every answer has `Cache-Control: private, no-store`.

## `GET /v1/exchange`

The state of the page.

```json
{
  "state": "available",
  "rate": { "stitches": 100, "beads": 5 },
  "balances": { "stitches": 2000, "beads": 40 },
  "limit": { "perDay": 10000, "remaining": 9500, "resetsAt": "2027-01-05T00:00:00.000Z" },
  "largestAmount": 2000,
  "comparison": [
    { "rarity": "common", "stitches": 1500, "beads": 75 },
    { "rarity": "rare", "stitches": 5000, "beads": 250 },
    { "rarity": "epic", "stitches": 15000, "beads": 750 }
  ]
}
```

- `state` is `available`, `switched_off`, `limit_reached` or `too_few_stitches`. If several reasons apply, the first in this order is given. Except for `available`, `largestAmount` is 0.
- `largestAmount` is the smaller one of the balance, rounded down to a multiple of 100, and `remaining`.
- `comparison` has every rarity, also those that cost more than the daily limit.

## `GET /v1/exchange/quote?stitches=500`

The preview. It changes and reserves nothing.

```json
{ "stitches": 500, "beads": 25, "balancesAfter": { "stitches": 1500, "beads": 65 } }
```

The refusals are those of the exchange, except `quote_outdated` and `idempotency_conflict`.

## `POST /v1/exchange`

Needs `Idempotency-Key`.

```json
{ "stitches": 500, "beads": 25 }
```

| Field | Rule |
|---|---|
| `stitches` | Whole number, at least 100, a multiple of 100 |
| `beads` | Whole number. The beads that the player saw |

Success, 200:

```json
{ "transactionId": "0198f2b0-0000-7000-8000-000000000001", "stitches": 500, "beads": 25, "balancesAfter": { "stitches": 1500, "beads": 65 } }
```

A repetition of the key has the same body and the header `Idempotent-Replay: true`. `balancesAfter` is then the one after the first time, also if other transactions followed.

| Status | Code | When |
|---|---|---|
| 400 | `invalid_request` | The amount is no multiple of 100, below 100 or no whole number, or the key is missing. `details.reasons` has `step` for a wrong amount |
| 401 | `sign_in_required` | No player is signed in |
| 403 | `account_blocked` | |
| 409 | `idempotency_conflict` | The key was used with another amount |
| 503 | `part_closed` | An administrator switched the exchange off |
| 409 | `quote_outdated`, with `details.beads` | The beads differ from the rate in force |
| 409 | `exchange_limit_reached`, with `details.remaining` and `details.resetsAt` | More than the rest of the day |
| 409 | `insufficient_balance` | Too few stitches |

If several apply, the first in this order is given, except that the sign-in is checked before the form.

```json
{ "error": { "code": "exchange_limit_reached", "message": "100 stitches are left today", "requestId": "…", "details": { "remaining": 100, "resetsAt": "2027-01-05T00:00:00.000Z" } } }
```

A browser waits 10 seconds for an answer. It may repeat with the same key as the shared rules say.

An answer up to and including `account_blocked` in the table, `rate_limited`, `internal_error` and `unavailable` come before the key was looked for or without a result. After a repetition they do not say whether the first request was carried out.
The browser then keeps the key and offers only the repetition. `idempotency_conflict` and everything below it are final for the key.

No answer has texts or names, so there is no parameter for the language.

# Contract: HTTP API of the Wallet

**Version**: 1 | **Sender**: browser, through the [gateway](../../003-player-identity/contracts/gateway.md) | **Receiver**: Platform API

The schemas are planned in `packages/contracts/src/wallet.ts`. Common errors are in the [contract registry](../../../docs/design/contracts.md#shared-rules). Every
request needs a signed-in player and only reaches the wallet of this player. No answer contains an account identifier, and every one has `Cache-Control: private, no-store`.

## `GET /v1/wallet`

```json
{
  "beads": 9,
  "stitches": 320,
  "refill": { "state": "available", "belowBeads": 10, "fillsUpTo": 500, "nextAt": null }
}
```

`state` is `available`, `used_today`, `open_session` or `balance_sufficient`. If several reasons apply, the first in this order is given. `nextAt` is the start of the next
day in UTC if the state is `used_today`, otherwise `null`.

## `GET /v1/wallet/transactions`

| Parameter | Rule |
|---|---|
| `currency` | Optional: `beads` or `stitches`. Without it, both |
| `locale` | Optional. Language of the names, by the [shared rule](../../../docs/design/contracts.md#shared-rules): `en` by default and for an unknown value |
| `cursor` | Optional. `nextCursor` of the page before. Anything else is 400 `invalid_request` |

The newest first, 20 for each page. `nextCursor` is `null` on the last page.

```json
{
  "items": [
    {
      "id": "0198f2a1-6c01-7000-8000-000000000002",
      "kind": "session_payout",
      "createdAt": "2027-01-04T18:22:07.120Z",
      "amounts": [{ "currency": "beads", "amount": 54, "balanceAfter": 979 }],
      "subject": { "type": "game", "id": "meteor-rush", "name": "Meteor Rush" }
    }
  ],
  "nextCursor": "41"
}
```

- `exchange` and `account_closure` can have two amounts. With a filter, an entry has the amount of this currency only.
- `subject` has the type `game`, `tournament` or `item`, or is `null` if the kind has none. `name` is `null` if it is no longer known, and the page then shows the kind alone.
- The kind is a stable code. The words for it are in the catalogs of the web application. An unknown kind is shown as "Other change".
- A correction has the kind `admin_adjustment` and neither a name nor a reason.

## `POST /v1/wallet/refill`

Needs `Idempotency-Key`. No body.

| Status | Code or body | When |
|---|---|---|
| 200 | `{ "added": 491, "beads": 500, "transactionId": "…" }` | Refilled. A repetition of the key has the header `Idempotent-Replay: true` and the same body |
| 409 | `refill_used_today`, with `details.nextAt` | One refill already on this day |
| 409 | `refill_open_session` | A paid session is open |
| 409 | `refill_balance_sufficient`, with `details.belowBeads` | 10 beads or more |
| 400 | `invalid_request` | The key is missing or no UUID |
| 403 | `account_blocked` | |

```json
{ "error": { "code": "refill_used_today", "message": "The refill of today was used", "requestId": "…", "details": { "nextAt": "2027-01-05T00:00:00.000Z" } } }
```

A browser waits 10 seconds for an answer. It may repeat with the same key as the shared rules say.

## Administrators

Paths, proof, audit and the format of the answers belong to the [administrative API](../../023-content-management/contracts/admin-api.md). The wallet provides two functions for it
and owns what they mean.

| Function | Permission | Input | Result |
|---|---|---|---|
| `transactionsForAdmin(tx, { accountId, from, to, kind, referenceId, after })` | `wallets.read` | Days in UTC, both included. Everything except the account is optional | Up to 50 **transactions**, the newest first, with one entry for each currency, so up to 100 entries. All entries of one transaction are on the same page. Each has `key`, `reference`, amount and balance after it, and for a correction `administratorId` and `reason` |
| `adjustBalance(tx, { accountId, currency, amount, reason, key, actor })` | `wallets.adjust` | `amount` from −10 000 to 10 000 without 0, `reason` with 10 to 500 characters after spaces at both ends are removed | `transactionId`, currency and new balance, or a refusal without any change |

The administrative API checks the permission from the proof and passes the `actor` on. `reason` is `null` after the account was deleted. The balances come from `balances`. `after` is the number
of the last transaction of the page before, and the next page starts with the one below it.

| Code of a refusal | When |
|---|---|
| `invalid_request` | Amount, currency or reason is not allowed |
| `not_found` | There is no such account |
| `insufficient_balance` | The balance would fall below 0 |
| `wallet_closed` (409) | The account was deleted |
| `idempotency_conflict` | The key was used with other content, including another reason or administrator |

Adding 500 beads:

```json
{ "accountId": "0198f2a0-0000-7000-8000-000000000007", "currency": "beads", "amount": 500, "reason": "Payout was lost in the incident of 4 January", "key": "admin:5b0c0f52-6a0e-4f0e-9d5e-1c3c5f1d2a10" }
```

With `"reason": "Mistake"` the answer is a refusal with `invalid_request`, and nothing changes.

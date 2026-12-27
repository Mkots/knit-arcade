# Contract: HTTP API of Accounts

**Version 1**, below `/v1`. Designed, not implemented. Sender: page of the platform through the [gateway](gateway.md). Receiver: Platform API.
Schemas will be in `packages/contracts/src/identity.ts`. The [shared rules](../../../docs/design/contracts.md#shared-rules) and the
[error envelope](../../001-engineering-foundation/contracts/http-api.md) apply. Time limit: 5 seconds, export 30 seconds.

## Fields

| Field | Rule |
|---|---|
| `email` | String. Spaces around it are removed. ASCII, one `@`, valid form, at most 254 characters |
| `password`, `newPassword` | String of 10 to 128 characters, counted as Unicode code points after normalization to NFC |
| `password` at the sign-in | String of 1 to 128 characters. A shorter one than the rules allow is a wrong password like any other |
| `currentPassword` | String of 1 to 128 characters |
| `token` | 43 characters of base64url, from the fragment of a link |
| Instants | RFC 3339 in UTC with milliseconds |

A body that breaks a rule is 400 `invalid_request`, with `details.fields`: a list of `{ "field": "password", "rule": "too_short" }`. Rules: `required`,
`invalid`, `too_long`, `too_short`, `common`, `equals_email`.

## Requests

| Request | Who | Body | Success | Errors besides 400, 429, 503 |
|---|---|---|---|---|
| `POST /auth/register` with `Idempotency-Key` | Guest | `email`, `password` | 201 `Account`, session starts. Repeated: 200 with `Idempotent-Replay: true` and a new session | 409 `email_taken`, 409 `idempotency_conflict`, 403 `account_blocked`, 503 `part_closed` |
| `POST /auth/sign-in` | Everybody | `email`, `password` | 200 `Account`, session starts. A session that came with the request ends | 401 `invalid_credentials`, 403 `account_blocked` with `details.blockedUntil`, an instant or `null` |
| `POST /auth/sign-out` | Everybody | `everywhere`: boolean, default false | 204, session ends. Also without a session | - |
| `POST /auth/password-reset` | Everybody | `email` | 202 `{}`, always the same | - |
| `POST /auth/password-reset/confirm` | Everybody with a link | `token`, `newPassword` | 204. Every session ends, none starts | 410 `link_invalid` |
| `POST /auth/email/confirm` | Everybody with a link | `token` | 200 `{ "result": "confirmed" }` or `"already_confirmed"` | 410 `link_invalid`, 409 `email_taken`, 403 `account_blocked` |
| `GET /account` | Everybody | - | 200 `{ "account": Account }`, for a guest `{ "account": null }` | - |
| `PUT /account/password` | Player | `currentPassword`, `newPassword` | 204 | 401 `sign_in_required`, 422 `invalid_credentials` |
| `PUT /account/email` | Player | `email`, `currentPassword` | 202 `Account` with `pendingEmail` | 401, 422 `invalid_credentials`, 409 `email_taken` |
| `POST /account/email/verification` | Player | - | 202 `{}`. Nothing is sent if the address is confirmed | 401 |
| `POST /account/export` | Player | - | 200 file `knit-arcade-<date>.json` as `attachment` | 401 |
| `POST /account/delete` | Player | `currentPassword` | 204, every session ends | 401, 422 `invalid_credentials`, 409 `open_game_session` or the code of another module |

A wrong current password is 422 and not 401, because the player stays signed in. `429 rate_limited` has the header `retry-after` in seconds. A repetition of a registration that was carried out is answered also when the limit for registrations is reached.
Only the registration needs an `Idempotency-Key`. Repeating any other request leads to the same state: a second change of the password with the old one is
refused, and a second deletion finds a guest.

A changed address that equals the present one is 400 with the rule `invalid`.

## Account

| Field | Content |
|---|---|
| `nickname` | Generated nickname |
| `email`, `emailConfirmed` | Address and whether it is confirmed |
| `pendingEmail` | Requested address that is not confirmed yet, or `null` |
| `registeredAt` | Instant |

The identifier of the account is not part of it.

## Links

| Purpose | Address | Works |
|---|---|---|
| Reset | `https://knit-arcade.win/reset-password#token=…` | Once, 60 minutes |
| Confirmation, change of the address | `https://knit-arcade.win/confirm-email#token=…` | 24 hours. Afterwards `already_confirmed`, while the address is confirmed and the link younger than 30 days |

The token is in the fragment, so no server, log or `Referer` sees it. The page removes it from the address bar, and only sends it when the visitor presses the button.

## Export

```json
{
  "format": 1,
  "createdAt": "2027-03-01T10:15:30.000Z",
  "modules": {
    "account": {
      "email": "purl@example.com", "emailConfirmedAt": null, "nickname": "WoollyOtter4821",
      "registeredAt": "2027-01-04T18:00:00.000Z",
      "signInSessions": [{ "startedAt": "2027-02-27T08:00:00.000Z", "lastUsedAt": "2027-03-01T10:00:00.000Z" }],
      "blocks": [{ "from": "2027-02-01T00:00:00.000Z", "until": "2027-02-02T00:00:00.000Z" }]
    },
    "wallet": {}
  }
}
```

`modules` has one entry for each participant that stores something about players. Its content belongs to the module.

## Examples

Successful:

```http
POST /api/v1/auth/register HTTP/1.1
Idempotency-Key: 0199d2b0-8888-7000-8000-000000000008

{ "email": "Purl@Example.com", "password": "<password>" }
```

```http
HTTP/1.1 201 Created

{ "nickname": "WoollyOtter4821", "email": "Purl@Example.com", "emailConfirmed": false, "pendingEmail": null, "registeredAt": "2027-01-04T18:00:00.000Z" }
```

Failing, for the same address in lower case and another key:

```http
HTTP/1.1 409 Conflict

{ "error": { "code": "email_taken", "message": "The address belongs to an account", "requestId": "0197a0b4-7c1e-7c55-9c0d-1f2a3b4c5d6e" } }
```

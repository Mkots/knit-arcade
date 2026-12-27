# Data Model: Player Identity

Designed, not implemented. All tables are in the schema `platform`. Identifiers are UUID version 7 that the Platform API creates, instants are `timestamptz`.
Other modules use the [functions](#functions-for-other-modules) and never these tables.

## account

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `email` | text, null | As typed, without spaces around it. At most 254 characters |
| `email_key` | text, null | `email` in lower case. Unique: `account_email_key` |
| `email_confirmed_at` | timestamptz, null | First or latest confirmation of the present address |
| `nickname` | text, null | At most 24 characters |
| `nickname_key` | text, null | `nickname` in lower case. Unique: `account_nickname_key` |
| `password_hash` | text, null | See [research](research.md#passwords) |
| `registered_at` | timestamptz, null | |
| `closed_at` | timestamptz, null | Set by the deletion |

Check: either `closed_at` is null and `email`, `email_key`, `nickname`, `nickname_key`, `password_hash`, `registered_at` are not, or `closed_at` is set and all
others except `id` are null.

States: **active** → **closed**, final. An active account is **blocked** at an instant if a block covers it. That is derived and never stored.

## registration_key

| Column | Type | Rule |
|---|---|---|
| `key` | uuid | Primary key, from `Idempotency-Key` |
| `account_id` | uuid, null | References `account`. Null after a deletion, so that a late repetition is refused |
| `created_at` | timestamptz | Removed after 24 hours |

The inputs are not stored. A repetition is compared with `email_key` and the password hash of the account.

## sign_in_session

| Column | Type | Rule |
|---|---|---|
| `token_hash` | bytea | Primary key, SHA-256 of the token, 32 bytes |
| `account_id` | uuid | References `account`. Index |
| `started_at` | timestamptz | |
| `last_used_at` | timestamptz | Written when it is older than 1 hour |

Valid while `now < last_used_at + 30 days` and `now < started_at + 90 days`. Ending a session deletes its row. The cleaner deletes expired ones.

## email_change

| Column | Type | Rule |
|---|---|---|
| `account_id` | uuid | Primary key, references `account`. One pending change for each account |
| `id` | uuid | New with each request. Unique |
| `email`, `email_key` | text | The requested address |
| `requested_at` | timestamptz | Removed after 48 hours, when no link can work any more |

## email_link

| Column | Type | Rule |
|---|---|---|
| `token_hash` | bytea | Primary key, SHA-256 of the token |
| `account_id` | uuid | References `account`. Index |
| `purpose` | text | `reset`, `confirm` or `change` |
| `email_key` | text | The address to which it was sent |
| `change_id` | uuid, null | Set for `change` only: `email_change.id` |
| `created_at`, `expires_at` | timestamptz | 60 minutes for `reset`, 24 hours for the others |
| `used_at` | timestamptz, null | |

A link works while it is unused, not expired, and `email_key` is still the address of the account (`reset`, `confirm`) or `change_id` is still the pending change.
Rows are removed 30 days after `created_at`. Setting a new password deletes all rows with `reset`.

## email_message

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `account_id` | uuid, null | References `account`. Null for a requested reset, whose account is looked up when it is sent |
| `kind` | text | `confirm`, `reset`, `change`, `change_notice` |
| `recipient` | text, null | Null after it was given up |
| `change_id` | uuid, null | For `change` |
| `created_at` | timestamptz | |
| `give_up_at` | timestamptz | `created_at` plus 60 minutes for `reset`, plus 24 hours for the others |
| `next_attempt_at` | timestamptz | Index where `state = 'waiting'` |
| `attempts` | integer | At least 0 |
| `state` | text | `waiting` or `given_up` |

**waiting** → deleted after the mail server accepted it, or if there is no reason to send it any more. **waiting** → **given_up**, removed after 30 days. No row
contains a link: the token is created when the message is sent.

## account_block

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `account_id` | uuid | References `account` |
| `reason` | text | 10 to 500 characters |
| `blocked_by` | text | Identifier of the administrator in the CMS |
| `starts_at` | timestamptz | |
| `ends_at` | timestamptz, null | Later than `starts_at`, which is the clock after the account was locked |
| `lifted_at` | timestamptz, null | Lifted, or replaced by a newer block |
| `lifted_by`, `lift_reason` | text, null | Both set or both null. `lift_reason` 10 to 500 characters |

Unique: `account_id` where `lifted_at` is null, so there is one current block. In force at `t`: `starts_at <= t`, `lifted_at` is null, and `ends_at` is null or later than `t`.

## Deletion and retention

| Table | Deletion of an account | Otherwise |
|---|---|---|
| `account` | Everything but `id` becomes null, `closed_at` is set | Kept, because the ledger refers to `id` |
| `registration_key` | `account_id` becomes null | 24 hours |
| `sign_in_session`, `email_change`, `email_link`, `account_block` | Rows deleted | See above. Blocks are kept while the account exists |
| `email_message` | Rows deleted, also those with its address as `recipient` | Until it is sent, or 30 days after it was given up |

Counters in Valkey have the hash of an address or of a network address in their key, and expire with their window.

## Functions for other modules

As in the [foundations](../../docs/design/foundations.md#functions-between-modules). `tx` is the open transaction of the caller.

| Function | Result |
|---|---|
| `requireActiveAccount(tx, accountId)` | Locks the row `for update`. `{ registeredAt }`, or the refusal `account_blocked`, or `sign_in_required` for a closed account |
| `lockAccount(tx, accountId)` | Locks the row. `active`, `blocked` or `closed` |
| `blockedAccounts(tx, instant)` | Identifiers with a block in force at the instant |
| `publicAccounts(tx, { accountIds } or { nickname })` | `{ accountId, nickname, registrationMonth }` for active accounts without a block in force. At most 100 identifiers, nickname without regard to case |

For the interface `AdminOperations`, which content-management defines and `main.ts` fills: `findAccount(tx, { nickname } or { email } or { accountId })` with the
state and the current block, `blockAccount(tx, { accountId, reason, endsAt, administratorId })` and
`unblockAccount(tx, { accountId, reason, administratorId })`. For a closed account, which is only found by its identifier, `state` is `closed`, and nickname, address and registration are null. An `endsAt` that is
not later than the clock after the lock is `invalid_request`. Blocking a closed account is `not_found`. Lifting without a block in force is `not_blocked`.

From the wallet, this module calls `grantEmailBonus(tx, accountId)` in the transaction of a confirmation. Amount and operation key belong to the wallet.

## AccountParticipant

| Member | Called | Rule |
|---|---|---|
| `name` | - | Key in `modules` of the export |
| `accountCreated(tx, { accountId, registeredAt })`, optional | At the registration, after the account exists | An error undoes the registration |
| `mayClose(tx, accountId)`, optional | Before a deletion, for all participants, with the account locked | Undefined, or a code such as `open_game_session` that refuses it |
| `closeAccount(tx, accountId)` | At the deletion, after all agreed | Removes personal data. Follows the lock order |
| `exportAccount(tx, accountId)`, optional | At an export, in one read-only transaction | A JSON value. Without this member the export has no entry for the module |

The composition root passes the participants in the order wallet, profile, then the others in the order of their number. A module that stores nothing personal has none.
Content-management takes part with `closeAccount` alone: it erases the reasons, nicknames and addresses in the audit of the platform about this account. It never refuses, and its audit is not part of the export.

## Event

`account.closed`, version 1, written to the outbox in the transaction of the deletion. `accountId` is set, `payload` is `{}`, `occurredAt` is `closed_at`. The
envelope belongs to [game-sessions](../007-game-sessions/spec.md).

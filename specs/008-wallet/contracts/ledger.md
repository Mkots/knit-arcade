# Contract: Ledger

**Version**: 1 | **Sender**: modules of the Platform API | **Receiver**: wallet | **Kind**: function calls inside of one process and one database transaction

The only way to change a balance. The module exports the functions from `apps/api/src/modules/wallet/index.ts`. The names and their arguments are those of
the [design foundations](../../../docs/design/foundations.md#functions-between-modules).

## Functions

| Function | Result | Notes |
|---|---|---|
| `post(tx, { key, kind, reference, postings })` | `{ transactionId, replayed, balancesAfter }` | One transaction of the ledger. `balancesAfter` has the currencies that it changed |
| `lockWallets(tx, accountIds)` | nothing | Locks the wallets in ascending order of the identifier. For every operation that posts for more than one player, or that locks the wallet before it knows what to post |
| `balances(tx, accountId)` | `{ beads, stitches }` | Reads without a lock. Call `lockWallets` first if a decision depends on it |
| `grantEmailBonus(tx, accountId)` | `{ granted }` | For player identity. `granted` is `false` if the account had the bonus before |
| `adjustBalance`, `transactionsForAdmin` | see [administrators](http-api.md#administrators) | For the administrative API |
| `walletParticipant` | an `AccountParticipant` | Starting balance, closing and export |
| `KINDS` | the closed list with currency, direction and other side | A constant without access to anything, for simulations as well |

The module gets its clock and `hasOpenSessions(tx, { accountId })` from the composition root. It imports no other module.

## `post`

| Field | Rule |
|---|---|
| `key` | 1 to 200 characters, unique over all operations, forever. Contains no personal data |
| `kind` | One of the [kinds](../spec.md#kinds-of-transactions), except `starting_grant`, `email_bonus`, `daily_refill`, `admin_adjustment` and `account_closure`, which only the wallet posts itself |
| `reference` | `{ type, id, gameId? }`. The type is one of `game_session`, `tournament`, `item`, `grant`, `exchange`, `day`. `gameId` is needed for `game_session` |
| `postings` | Two for one currency, four for `exchange`. Each has `side`, `currency` and `amount`, and the side `player` an `accountId`, the side `escrow` a `tournamentId` |

- The amounts are whole numbers, not 0, and add up to 0 for each currency. An operation that is worth 0 does not call `post`.
- At most one player appears. Three prizes are three calls in one database transaction, after `lockWallets` with all three players.
- The wallet does not check whether the account is blocked. Refunds, payouts and prizes also reach a blocked player. The caller decides with `requireActiveAccount`.
- Every rule that decides **when** and **how much** belongs to the caller.

### Which kind belongs to what

| Cause | Kind | Example of a key |
|---|---|---|
| Stake, continue, payout, refund of a session, unused continue | `session_stake`, `session_continue`, `session_payout`, `session_refund`, `continue_refund` | `session:<id>:payout` |
| Entry, prize and returned entry of a tournament | `tournament_entry`, `tournament_prize`, `tournament_refund` | `tournament:<id>:prize:<place>`, `tournament:<id>:refund:<entryId>` |
| Entry of a deleted player in a cancelled tournament | `escrow_forfeit` | `tournament:<id>:refund:<entryId>`, the same key as for a returned entry, so that an entry leaves the pool only once |
| Beads in the bundle of a level | `level_reward` | chosen by daily rewards from its source key |
| Stitches in any bundle | `reward_bundle` | chosen by daily rewards from its source key |
| Purchase, item that is owned already | `shop_purchase`, `item_compensation` | chosen by the shop |

The owner of an operation decides its keys. Those of tournaments are in the [data model of tournaments](../../021-tournaments/data-model.md).

### Errors

Each error is thrown, and the whole database transaction of the caller has to be rolled back.

| Code | When | For a player |
|---|---|---|
| `insufficient_balance` | A balance of a player or an escrow would fall below 0 | 409 `insufficient_balance`. For an escrow it is a defect of the caller, so 500 and an alarm |
| `idempotency_conflict` | The key exists with another kind, reference or postings | 409 `idempotency_conflict` |
| `wallet_closed` | The account was deleted, and the key is new | The caller avoids it. `grantBundle` for example answers that nothing was granted |
| `invalid_transaction` | A rule of this contract is broken | 500. A defect of the caller |

A key that exists with the same content returns the first result with `replayed: true`, also for a closed wallet. `balancesAfter` are then those of the first
time, not the present ones.

### Locks and time

- `post` locks the wallet of the player, then the escrow. The caller locks account, game session, tournament and entry before that, in the
  [order of the foundations](../../../docs/design/foundations.md#transactions).
- Whoever pays from an escrow holds the lock of the tournament against new entries. Otherwise an entry and a prize could wait for each other.
- The call waits for a lock as long as the statement limit of the connection allows, and does not repeat by itself. The caller repeats the whole operation with the same key.

## Examples

A stake that succeeds:

```json
{
  "key": "session:0198f2a1-6c00-7000-8000-000000000001:stake",
  "kind": "session_stake",
  "reference": { "type": "game_session", "id": "0198f2a1-6c00-7000-8000-000000000001", "gameId": "meteor-rush" },
  "postings": [
    { "side": "player", "accountId": "0198f2a0-0000-7000-8000-000000000007", "currency": "beads", "amount": -50 },
    { "side": "games", "currency": "beads", "amount": 50 }
  ]
}
```

```json
{ "transactionId": "0198f2a1-6c01-7000-8000-000000000002", "replayed": false, "balancesAfter": { "beads": 950 } }
```

The same with a balance of 40 beads throws `insufficient_balance`, and no row is written.

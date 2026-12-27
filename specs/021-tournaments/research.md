# Research: Tournaments

No library is added. Nothing here was measured yet. What is assumed about other features is in [plan.md](./plan.md#dependencies).

## Places from recorded attempts

- **Decision**: a settlement adds one row for each attempt. Scores and places are always computed from these rows.
- **Rationale**: a settlement already holds the lock of the wallet when its participants run, so it must not lock a sum in the entry. Rows that are only
  added have no lost updates, and the order in which they arrive does not matter.
- **Alternatives**: a running sum in the entry needs a lock against the lock order. Events would show the score later than the payout.

## Copy of the standings

- **Decision**: the whole order as one value in Valkey that expires after 3 seconds, computed by the first reader.
- **Rationale**: many readers of one page need one query, and nothing has to be kept in step. After a loss the next reader fills it again.
- **Alternatives**: a sorted set as in `016-leaderboards` needs updates, a rebuild and an encoding of five criteria in one number. A tournament is
  smaller by an order of magnitude. Only PostgreSQL would be correct as well, but repeats the same query for each reader.
- **To check**: the time of the query with 10 000 attempts, in the test of SC-003.

## State from the clock

- **Decision**: scheduled and running follow from the clock. Only the closing and the final states are stored.
- **Rationale**: the first entry is accepted at the exact start, without waiting for a loop.
- **Alternative**: a stored state for each phase would be late by the pause of the loop.

## Eligibility of participants

- **Decision**: the final transaction locks the accounts of all participants in the order of their identifiers with `lockAccount`, before the tournament.
- **Rationale**: a block, a deletion or a settlement of a participant then happens completely before or after it. It follows the lock order.
- **Cost**: other requests of these players wait during this transaction. The time is limited by SC-003 and observed there.
- **Alternatives**: reading the states without a lock could pay a prize to an account that is being closed. A check after the wallet would lock an account
  after a wallet, against the lock order.

## Accounts to lock while cancelling

- **Decision**: cancelling is one transaction. It reads the accounts with an entry, locks them, locks the tournament, and reads the entries again. If there is a new one, it returns to a savepoint, which
  releases the locks, and starts again.
- **Rationale**: a running tournament can get an entry at any moment, and accounts have to be locked before the tournament. State, returned entries and the entry of the audit commit together.
- **Alternatives**: a state between running and cancelled, with the return of the entries afterwards, needs one more state that everybody has to understand. Locking the tournament first breaks the lock order.
- **Limit**: after 5 rounds the function throws. The whole transaction is undone, nothing is recorded under the key, the answer is 503 `unavailable`, and a repetition starts anew.

## One transaction for the finalization

- **Decision**: places, prizes, event and state commit together. XP and stitches follow from the event.
- **Rationale**: three prizes are three wallets. XP could touch the wallets of all participants through rewards of levels.
- **Alternative**: batches with a state of their own could be continued, but would show half a result.

## Identifier

- **Decision**: a tournament has the identifier of its document in the CMS.
- **Rationale**: one document is one tournament. A second identifier would need a table to translate.
- **Alternative**: an own UUID version 7, as the page of the foundations names it for tournaments. No order by identifier is needed here.

## Rounding of prizes

- **Observation**: all entries are multiples of 50, so 30 and 20 percent are always whole numbers. The rest of the rounding never occurs with the entries of today.
- **Decision**: the rule stays in the function and is tested with pools that no tournament can have today.

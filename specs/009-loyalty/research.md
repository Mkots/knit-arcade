# Research: Loyalty

No library is chosen here, so no documentation of one was checked. The behaviour of row locks and of `on conflict` in PostgreSQL is assumed from its documented rules for
`READ COMMITTED`, and the integration tests with simultaneous calls have to show it.

## Where stitches are calculated

- **Decision**: in the transaction of the settlement for sessions and active days, from an event for entries.
- **Rationale**: a player sees payout and stitches together. An error in the grants of a tournament with many entries must not hold back its prizes. The outbox gives each account a transaction of its own.
- **Alternatives**: everything from events shows a result without its stitches for a moment. Everything in the finalization makes the longest transaction of the platform longer.

## Grants before the multiplier is known

- **Decision**: pay with 1000 permille and add the difference.
- **Rationale**: 1000 is the smallest multiplier, so a correction is never negative and no stitches have to be taken back.
- **Alternatives**: hold back all stitches until the finalization, which a player notices as a missing reward. Use the level at midnight, which is wrong for sessions that are still open.

## How no provisional grant is missed

- **Decision**: a shared lock on the row of the season, held by each provisional grant and refused by the finalization.
- **Rationale**: without it, a grant could read "not final", and commit after the correction looked for provisional rows.
- **Alternatives**: repeat the correction for some hours, which hides the problem. A lock for the whole table, which stops all settlements.

## Correction by a loop and not in the event

- **Decision**: the event creates a run, and the loop works in one transaction for each account.
- **Rationale**: after a closing that was blocked for a day, thousands of accounts have provisional grants. One transaction would lock all of them.
- **Alternatives**: one transaction for all, or one event for each account, which repeats data that a query finds.

## One posting for each grant

- **Decision**: the correction of each grant is a posting of its own.
- **Rationale**: the page shows it at the grant, and the key follows from the grant.
- **Alternatives**: one posting for each player is shorter in the history of the wallet and cannot be explained line by line.

## Season of an entry

- **Decision**: the season of the last instant of the tournament.
- **Rationale**: the event has this instant, XP follows the same rule, and all participants get the same season.
- **Alternatives**: the season of the payment, which needs another field in the event and makes two entries of one tournament differ.

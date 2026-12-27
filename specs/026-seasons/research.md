# Research: Seasons

No library is chosen here, so no documentation of one was checked. Advisory locks, `for share` and `lock_timeout` of PostgreSQL are used by their documented rules. That they work together as described is an assumption until the
integration tests with simultaneous connections ran.

## No switch at midnight

- **Decision**: everything of a season has the identifier of the season in its key, and the identifier follows from the clock.
- **Rationale**: a job that resets levels can be late, run twice or stop halfway.
- **Alternatives**: a column "current season" that a job changes, or setting XP of all players to 0.

## Closing in one transaction

- **Decision**: all results, `finalized_at` and the event are committed together. Statements write 1000 rows at a time.
- **Rationale**: 10 000 rows are little for PostgreSQL, and a single commit removes all states in between. A repetition starts from the beginning and has nothing to clean up.
- **Alternatives**: batches with a commit each and a mark for the progress. They are needed when one transaction takes minutes, and make results visible that are not final. If SC-002 fails with more players, look at this again.

## How the closing knows that nothing is open

- **Decision**: three questions in a fixed order: sessions, tournaments, events.
- **Rationale**: every consequence is an open session, an open tournament or a waiting event at any moment, because the outbox records a consumption and the next event together.
- **Alternatives**: wait for a fixed time, which is wrong after a failure. Counters for each season, which are one more thing that can be wrong.

## A charge that is stored after midnight

- **Decision**: `hasOpenSessions` with `chargedBefore` waits for starts that are being committed. 007 owns the way in which it does that.
- **Rationale**: the instant is taken before the commit. Without waiting, the closing could look between both.
- **Alternatives**: start the closing a minute later and limit all transactions to less. It works as long as nobody forgets the limit.

## Locks instead of a queue

- **Decision**: an advisory lock for the closing and the deletion of accounts, and a shared lock on the row of the season for provisional multipliers.
- **Rationale**: each guards exactly one race, is held for a short time, and ends with the transaction.
- **Alternatives**: the isolation level `SERIALIZABLE`, which makes every settlement at the turn of the month ready to be repeated.

## Interfaces to avoid a circle

- **Decision**: this module defines conditions, standings, order and level tracks as interfaces.
- **Rationale**: 007, 011, 016 and 021 need `seasonOf`. Importing them from here would be circular, which the constitution forbids.
- **Alternatives**: a package of its own for the calendar. It would solve only a part, and nothing outside of the API uses it.

## Names of months

- **Decision**: `Intl.DateTimeFormat` in the web application, with the time zone UTC.
- **Rationale**: ADR-0037 proposes it for all dates, and the API sends no sentences.
- **Alternatives**: a name stored by the API, which would be in one language.

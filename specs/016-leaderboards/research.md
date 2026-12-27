# Research: Leaderboards

Checked on 2026-12-27: the code and the settings of the repository (`maxmemory 128mb`, `allkeys-lru`, no persistence), `iovalkey` 0.4.0 as installed, and `fast-check` 5.0.1 in the registry of npm.
The order of equal scores and the atomic execution of scripts are known properties of Valkey. The first test of the store has to confirm both with the pinned image. Nothing was measured.

## Sorted set, or only PostgreSQL

- **Decision**: a sorted set for the season ranking, with PostgreSQL behind it.
- **Why**: the design foundations give the ranking a copy in Valkey. The own place is a count of all players ahead, which every signed-in reader asks for.
- **Alternative**: PostgreSQL alone. With an index and 10 000 rows this is probably fast enough, and the design keeps it as the complete second way. If a measurement by 028 confirms it, the copy can be
  removed without a change for players. This would be a new decision about ADR-0006.

## Ties in a sorted set

- **Decision**: score `−xp`, and a member that begins with the instant in 13 digits.
- **Why**: equal scores are ordered by the member, so the set has the whole order.
- **Alternatives**: XP and time in one score, which exceeds the 53 bits that are exact. Sorting ties after reading, which gives wrong places at the border of the first 100.

## The loop reads, events only wake it

- **Decision**: events name an account, and the loop reads its present XP.
- **Why**: writing the value of the event would need an order between events, rebuilds and blocks. A failure of Valkey would also leave events unprocessed, and seasons waits for them.
- **Alternatives**: writing to Valkey in the consumer. Polling for changed rows by time, which misses rows that are committed late.

## Noticing a loss

- **Decision**: a stored count that only the start of a rebuild creates, compared on every reading and before every change in the same script, and the generation in the memory of the process.
- **Why**: Valkey may evict a single key. A mere test for existence would not notice that one of three is gone. If a change could
  create the count, one award after a full loss would leave a ranking of one player that looks complete.
- **Alternative**: protecting the keys from eviction, which needs another policy or another instance.

## Blocks

- **Decision**: ask for the present list of blocked accounts every 2 seconds.
- **Why**: a block with an end expires without an event. The list is short.
- **Alternative**: events for the start and the end of a block, which need a job that notices the end.

## Best scores in PostgreSQL

- **Decision**: one row for each player, game and season.
- **Why**: 50 rows from an index need no cache, and the consumer writes them together with its entry about the event.
- **Alternatives**: a query over all sessions, which belong to 007 and grow. A sorted set for each game, with the same effort as above for less gain.

## First fill of the best scores

- **Decision**: a row in PostgreSQL says that the fill of a season is complete. Until then it is repeated from the start.
- **Why**: a present score does not show that all are there. It can come from an event, or from a fill that stopped.
- **Alternatives**: remembering the last page, which saves little and needs more states. Filling in the migration, which cannot ask game sessions through its function.

## Assumptions about other modules

| Module | Assumption | If it is different |
|---|---|---|
| 003 | `blockedAccounts` is a query that can run every 2 seconds | Longer interval, and FR-004 has to change |
| 007 | The outbox delivers normally within 1 second after the commit, as its [contract](../007-game-sessions/contracts/domain-events.md) says | FR-004 has to change |
| 011 | Offers `seasonXp`, `seasonXpPlace` and `levelForXp` | The module cannot read XP |
| 026 | `seasonResults` can answer for the places up to 100 and for one account. `seasonState` exists. The result of a deleted account is removed, as its data model says | The gaps are read in another way |

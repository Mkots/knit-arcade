# Research: Player Profile

The feature needs no new library. Nothing about a library was looked up, because it only uses what the [stack](../../.specify/memory/stack.md) has. The behaviour of row locks and of
`insert … on conflict` in PostgreSQL is taken from general knowledge and is checked by the integration tests that the plan names.

## Statistics: counted or calculated

**Decision**: keep one row for each player and game, and the identifiers of the counted sessions.

**Rationale**: a profile reads at most a handful of rows. The identifiers make "once" a constraint of the database, also when an event is repeated or a rebuild meets a settlement whose
event is still waiting.

**Alternatives**: calculating from the sessions for each request reads thousands of rows for a heavy player and needs a function in game-sessions that nobody else uses. Counting without identifiers
counts a session twice if a rebuild has read it before its event arrives. A cut-off instant does not help, because sessions are not committed in the order of their instants.

## History of tournaments: a copy

**Decision**: store name, games, place and number of participants when the tournament is finalized.

**Rationale**: the result never changes afterwards, and a profile does not depend on the size of a tournament.

**Alternatives**: a query to tournaments for each profile. It would need one more function between modules and an index for a view of another feature.

## An appearance is always complete

**Decision**: a request names all three items, and the row has three columns that are never null.

**Rationale**: the last request wins as a whole, a repetition is harmless, and no page needs a rule for a missing part.

**Alternatives**: a request for each place. Two tabs could then create a combination that nobody chose.

## No cache

**Decision**: every response is `private, no-store`, and nothing is in Valkey.

**Rationale**: a block has to work at the next request. A profile costs seven small queries.

**Alternatives**: a short cache with an invalidation at blocks, deletions and changes. It is an optimization for a load that does not exist. The load test of platform-quality can show the need.

## Parts that fail alone

**Decision**: each part is read by its own query outside of a common transaction, with a limit of 2 seconds, and becomes `unavailable` if it fails.

**Rationale**: an error inside a transaction of PostgreSQL would end all later queries of it. Small differences in time between the parts do not matter to a visitor.

**Alternatives**: one request of the browser for each part. This costs more requests, and the page would not be complete without scripts.

## Assumptions

- Events arrive as in the [contract of game-sessions](../007-game-sessions/contracts/domain-events.md): at least once, with the effect and the consumption in one transaction.
- `ownedItems` and `itemsById` of the shop return name, type, rarity, origin and picture.
- `runningSeason(tx, instant)` of seasons returns identifier and name, with a default for a season without a definition.

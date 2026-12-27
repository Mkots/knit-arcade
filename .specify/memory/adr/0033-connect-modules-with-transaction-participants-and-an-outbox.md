# ADR-0033 — Connect modules with transaction participants and an outbox

**Status** Accepted

**Date** 2026-12-27

**Scope** apps/api

**Supersedes** None

## Context

One settlement changes the ledger, loyalty, XP, levels, tournaments, statistics, quests, achievements and rankings. If the module for sessions called all of them, it would depend on every other one. If everything were an event, a player could see a payout without the XP that belongs to it.

## Decision

- What must be true together is done in one transaction. The module that owns the cause defines a small interface, and the composition root passes the participants in a fixed order.
- Everything else follows from an event. It is written into the table `platform.outbox_event` in the same transaction.
- A loop in the same process reads events in their order for each account, and gives them to each consumer. The consumer writes its effect and the entry `(consumer, event)` in one transaction, so a repetition finds the entry and does nothing.
- An event that fails is repeated with growing pauses, and stops only its own consumer for that account. After ten failures it raises an alarm.
- Events that grant something carry the instant of their cause, and the effect belongs to that season and day.

## Alternatives

- **Direct calls everywhere**: circular dependencies, which the constitution forbids.
- **Only events**: temporary contradictions between balance, XP and tournament, and more cases to explain.
- **A broker or streams in Valkey**: another place for data that must not be lost.
- **Triggers in the database**: rules outside of TypeScript, hard to test and to find.

## Consequences

- The order of participants and the order of locks have to be the same everywhere. Both are in the [design foundations](../../../docs/design/foundations.md#transactions).
- Quests and achievements appear a moment after the payout, normally below two seconds.
- Processed events are removed after 90 days, their consumption entries with them.

## Related requirements

This record supports `req:game-sessions/fr-015`, `req:game-sessions/fr-019`, `req:wallet/fr-006`,
`req:achievements/fr-009`, `req:progression/fr-006`, `req:progression/fr-013` and `req:player-profile/fr-009`. They
are in the specifications [game-sessions](../../../specs/007-game-sessions/spec.md),
[wallet](../../../specs/008-wallet/spec.md), [achievements](../../../specs/012-achievements/spec.md),
[progression](../../../specs/011-progression/spec.md), [player-profile](../../../specs/004-player-profile/spec.md).

## References

- [Stack: backend](../stack.md#backend)

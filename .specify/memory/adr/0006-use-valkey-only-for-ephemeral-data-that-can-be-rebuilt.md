# ADR-0006 — Use Valkey only for ephemeral data that can be rebuilt

**Status** Accepted

**Date** 2026-12-25

**Scope** apps/api, future platform features

**Supersedes** None

## Context

Caches, rate limits, presence, launch tickets and leaderboard projections need fast access and expiry. None of them may put
the assets of a player at risk. The brief prescribes Valkey.

## Decision

Valkey holds only data that can expire or be rebuilt from PostgreSQL. It is never the only place of a balance, a transaction,
a reward, progression, an item or an achievement.

- Persistence is switched off in the local configuration, so that losing the data is a normal event during development.
- Duplicate rewards are prevented by constraints in PostgreSQL, never by a key in Valkey.
- A projection such as a leaderboard has a documented way to rebuild it before it ships.

## Alternatives

- **Redis.** Excluded by the approved stack.
- **Valkey as a durable store.** Append-only files still allow losing the latest writes, and it has no constraints.
- **PostgreSQL for everything.** Possible at a small scale, but expiry and rate limits fit it badly.

## Consequences

Emptying Valkey costs speed, not assets. Each feature that uses it has to say how it recovers. Presence and rate limits start
again from nothing.

## Related requirements

This record supports `req:engineering-foundation/fr-002`, `req:engineering-foundation/fr-005` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [Stack: data](../stack.md#data)

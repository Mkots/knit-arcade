# ADR-0028 — Authorize game sessions with signed tickets and settle them in the Platform API

**Status** Accepted

**Date** 2026-12-27

**Scope** apps/api, apps/game-server

**Supersedes** None

## Context

The browser starts a game at the Game Server, but only the Platform API knows whether it was paid for. The result comes from the Game Server, but only the Platform API knows what it is worth. Every step can be repeated, lost, or arrive late.

[ADR-0006](0006-use-valkey-only-for-ephemeral-data-that-can-be-rebuilt.md) mentions launch tickets in Valkey. The signed tickets of this record replace them, and the rest of that record stays in force.

## Decision

- The Platform API charges the stake and creates the session in one transaction, and then gives the browser a ticket: signed with Ed25519, valid for 60 seconds, with the session, the game and the purpose, and without the account.
- The Game Server checks the ticket with the public key, and wins the session by reporting its start. The Platform API accepts one start only.
- The Game Server renews a lease of 60 seconds every 10 seconds, and reports the result with an identifier until it gets an answer.
- The Platform API settles or refunds in one transaction that locks the session. Whoever commits first decides, and everything later changes nothing.
- A technical failure is only what the platform sees itself: no start within 120 seconds, an expired lease, or a failure reported by the Game Server. The word of a browser is never enough.
- A session normally ends at the latest 900 seconds after its charge, and later only after an interruption of the platform.

## Alternatives

- **The Platform API calls the Game Server**: both would have to be reachable for a charge, and a lost answer leaves a paid session that nobody knows.
- **A queue between both**: another service to operate for a few reports a second. Repeating a request with an identifier has the same effect.
- **Charging at the end**: a player without beads could play, or leave before paying.
- **A shared secret for tickets**: the Game Server could then create tickets.

## Consequences

- No distributed transaction exists. The worst case is a session that ended well and is refunded, because its result did not arrive within the lease.
- Both services need clocks that differ by less than a few seconds. They run on the same server.
- The private key is a new credential of the Platform API, and the service credential one of both. They follow [ADR-0023](0023-keep-the-credentials-of-production-in-the-environment-of-pier.md).

## Related requirements

This record supports `req:game-sessions/fr-001`, `req:game-sessions/fr-007`, `req:game-sessions/fr-008`,
`req:game-sessions/fr-013`, `req:game-sessions/fr-015`, `req:game-sessions/fr-017`, `req:game-sessions/fr-018`,
`req:game-server/fr-005`, `req:game-server/fr-015` and `req:game-server/fr-016`. They are in the specifications
[game-sessions](../../../specs/007-game-sessions/spec.md), [game-server](../../../specs/022-game-server/spec.md).

## References

- [Stack: backend](../stack.md#backend)

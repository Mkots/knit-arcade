# ADR-0013 — Treat every game as untrusted by the platform

**Status** Accepted

**Date** 2026-12-25

**Scope** Platform and games

**Supersedes** None

## Context

A game is separate code on a separate origin. It has to be treated as if somebody else controlled it, even if it comes from this
repository.

## Decision

- Operators list the trusted game origins apart from the manifests. A manifest alone does not make an origin trusted.
- The host accepts a message only from the window of its frame and the exact origin of the game, and validates its shape.
- Messages are sent to an exact origin, never to `*`.
- A game gets an opaque session identifier and the granted capabilities. It never gets a cookie, a token or an address of the
  API.
- A capability is granted if the game asks for it and its manifest declares it. The host checks it on each request.

## Alternatives

- **Trusting first-party games.** One compromised dependency of a game would reach every account.
- **A token for each game.** Not needed as long as the platform acts for the game. A short-lived launch ticket can be decided
  with game sessions.

## Consequences

Every platform function that a game needs has to be offered through the protocol. That is more work, and it is the place where
rights are checked.

## Related requirements

This record supports `req:engineering-foundation/fr-012`, `req:engineering-foundation/fr-013`, `req:engineering-foundation/fr-014`, `req:engineering-foundation/fr-019`, `req:engineering-foundation/fr-020` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [Stack: games](../stack.md#games)

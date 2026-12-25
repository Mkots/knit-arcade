# ADR-0008 — Connect games through a versioned postMessage protocol

**Status** Accepted

**Date** 2026-12-25

**Scope** packages/game-protocol, packages/game-sdk, packages/game-host

**Supersedes** None

## Context

Platform and games are deployed separately, so both ends will run different versions at the same time. Everything between them
goes through `postMessage`, which any window can call with any data.

## Decision

Three packages with one job each:

- `game-protocol` defines versions, messages, errors, capabilities and compatibility rules as schemas. It has no framework.
- `game-sdk` is the end of the game. `game-host` is the end of the platform. Neither imports the other.

Messages are a discriminated union of requests, responses and events in one envelope. The handshake keeps the envelope of
version 1 forever and picks the highest version that both sides know. The rules are in the
[contract](../../../specs/001-engineering-foundation/contracts/game-protocol.md).

## Alternatives

- **One shared package.** Each side would ship the code of the other.
- **A MessageChannel after the handshake.** It saves the origin check for later messages, but loses the simple rule that every
  message is checked, and the port outlives a navigation of the frame.
- **An RPC library.** It would decide about versioning and validation, which are the point of this protocol.

## Consequences

A game built today keeps working while the platform moves on, as long as the platform supports its version. Dropping a version
is a breaking change that needs its own decision.

## Related requirements

This record supports `req:engineering-foundation/fr-010`, `req:engineering-foundation/fr-011`, `req:engineering-foundation/fr-012`, `req:engineering-foundation/fr-015`, `req:engineering-foundation/fr-016`, `req:engineering-foundation/fr-017` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [Stack: games](../stack.md#games)

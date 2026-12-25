# ADR-0007 — Deliver games as cross-origin iframes

**Status** Accepted

**Date** 2026-12-25

**Scope** Platform and games

**Supersedes** None

## Context

Games use different engines, are released on their own and may contain faults. The platform must neither compile their code nor
share its origin, storage or cookies with them.

## Decision

The platform loads each game in an iframe from another origin.

- `game-host` creates the frame, refuses an address on the origin of the platform, and removes the frame at the end.
- The frame is sandboxed. It keeps its own origin, so that messages have an origin that can be checked.
- The platform learns about games from manifests at run time. A new game needs neither a build nor a change of the web
  application.

## Alternatives

- **Importing games as packages, or module federation.** Game code would run with the rights of the platform, and a game
  release would touch the platform.
- **Iframes on the same origin.** The sandbox would be worthless, because a game could reach into the platform.
- **Web Components or workers.** Neither gives a security boundary for code with a user interface.

## Consequences

A crash or a compromised dependency stays inside the frame. Everything crosses the boundary as a message, which costs an
asynchronous protocol. Each game needs an origin of its own in every environment.

## Related requirements

This record supports `req:engineering-foundation/fr-010`, `req:engineering-foundation/fr-018`, `req:engineering-foundation/fr-019` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [Stack: games](../stack.md#games)

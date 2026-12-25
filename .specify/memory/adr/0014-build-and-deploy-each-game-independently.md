# ADR-0014 — Build and deploy each game independently

**Status** Accepted

**Date** 2026-12-25

**Scope** games/*

**Supersedes** None

## Context

A game release must not wait for the platform, and a platform release must not rebuild games. The brief sets Phaser for Meteor
Rush, vanilla TypeScript for Memory Grid and PixiJS for Dungeon Run.

## Decision

Each game in `games/` is a Vite application that builds to static files.

- It depends on `game-sdk` and on its own engine, and on nothing else of the platform.
- An engine is a dependency of its game only.
- It is deployed to its own origin and becomes available through a manifest.
- `apps/game-sandbox` is the smallest application that follows these rules. It is a fixture and no game.

## Alternatives

- **One bundle with all games.** Players would download every engine, and one game could block the release of another.
- **One engine for all games.** The three games have different needs.

## Consequences

Games can be rolled back alone and have separate budgets for size. Shared visual parts have to be shared deliberately, not by
importing the UI package of the platform. The engines are installed when their games are implemented.

## Related requirements

This record supports `req:engineering-foundation/fr-010`, `req:engineering-foundation/fr-019` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [Stack: games](../stack.md#games)

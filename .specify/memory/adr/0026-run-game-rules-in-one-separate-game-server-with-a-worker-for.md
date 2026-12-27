# ADR-0026 — Run game rules in one separate Game Server with a worker for each game

**Status** Proposed

**Date** 2026-12-27

**Scope** apps/game-server, packages/game-module, games/*/server

**Supersedes** None

## Context

The owner decided that all rules of games run on a server, in one process of its own in TypeScript on Node.js, with a module for each game, and that every game can run alone in a demo mode. The Platform API must stay a modular monolith and must not import a game.

This needs a clarification of three records that stay in force. [ADR-0004](0004-build-the-backend-as-a-hono-modular-monolith.md) speaks about `apps/api` only, so a second process does not contradict it, but principle III of the constitution asks for one deployable backend. [ADR-0014](0014-build-and-deploy-each-game-independently.md) lets a game depend on the SDK and its engine only, and knows no server part. [ADR-0009](0009-settle-the-virtual-economy-on-the-server.md) says that games report what happened; now a server that we run reports it.

## Decision

- `apps/game-server` is one Node.js process. It knows sessions, connections and time, and nothing about accounts, balances or prices. It has no database.
- The server part of a game is the package `games/<id>/server`. It depends on `packages/game-module` and on nothing else of the repository. It is a set of pure functions: time, randomness and commands are passed to it.
- The Game Server lists its modules in one registry file. It is the only part of the platform that may import from `games/`, and only from `games/<id>/server`.
- Each module runs in a worker, which is a child process of its own with a memory limit, in the same container and deployment. A supervisor ends a worker that crashes or does not answer for 2 seconds, reports its sessions as failed, and starts it again. Other games continue.
- The client of a game may import the message schemas that its server package exports as `./messages`, and nothing else from there.
- The same server starts with a single module and without the platform. A small host page then offers the demo mode.
- Principle III of the constitution is amended as drafted in version 2.0.0. **The Game Server must not be built before that amendment is accepted.**

## Alternatives

- **Rules in the Platform API**: a loop of 20 ticks a second beside the transactions of the wallet, and an import of every game. Rejected by the owner.
- **A process for each game**: stronger isolation, but three more containers in 5.4 GB of memory and three deployments.
- **All modules in one thread**: the simplest, but an endless loop in one game stops all of them.
- **A worker thread for each game**: less memory, but it cannot always be stopped. In a trial during the design on Node.js 26.15 and macOS, a
  loop that filled arrays ignored the memory limit of the thread and also `terminate()`. A child process ended within 40 ms after `SIGKILL`.
- **Change nothing, results from the client**: anyone could send themselves a victory.

## Consequences

- The state of running games is lost with the process. This is accepted, because such sessions are refunded.
- A change of the rules of a game is a release of the Game Server, and a change of its presentation is a release of the game. Both agree through the major version of the module.
- Modules are code of this repository and trusted as such. A worker protects against mistakes, not against an attacker. Third-party games would need another decision.
- Look at this again when one process no longer carries the load, or when a game needs state that must survive a restart.

## Related requirements

This record supports `req:game-server/fr-001`, `req:game-server/fr-002`, `req:game-server/fr-003`,
`req:game-server/fr-017`, `req:game-server/fr-018` and `req:platform-quality/fr-006`. They are in the specifications
[game-server](../../../specs/022-game-server/spec.md),
[platform-quality](../../../specs/028-platform-quality/spec.md).

## References

- [Stack: platform](../stack.md#platform)
- [Stack: games](../stack.md#games)

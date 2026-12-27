# ADR-0027 — Relay the traffic of games through the page of the platform

**Status** Accepted

**Date** 2026-12-27

**Scope** packages/game-host, packages/game-sdk, packages/play-protocol, apps/web

**Supersedes** None

## Context

A game client needs a connection to the Game Server with up to 30 messages a second. [ADR-0013](0013-treat-every-game-as-untrusted-by-the-platform.md) forbids giving a game a token or an address of the platform, and leaves a launch ticket open for the feature of game sessions. The constitution allows a game to talk to the platform only through the versioned game protocol.

## Decision

- The game sends commands and receives states through the game protocol, by `postMessage`, as every other function of the platform.
- The page of the platform holds the WebSocket to the Game Server. It alone sees tickets, and it checks origin, window, shape, size, rate and capability of each message before it forwards it.
- The content of a command and of a state is opaque to the page. Only the game client and its server module know it.
- The standalone demo uses the same host package with a local Game Server, so a game client has no second way to connect.

## Alternatives

- **A WebSocket from the game to the Game Server**: saves a hop in the browser of well below a millisecond, but puts a ticket into untrusted code, needs an exception in the constitution and a second protocol for the SDK.
- **Server-sent events and HTTP requests**: no new dependency, but each command becomes a request with its overhead, and the order of commands needs more care.
- **WebRTC**: made for lower delays than these games need.

## Consequences

- A game never learns an address or a credential, so ADR-0013 stays exactly as it is.
- When the page is blocked, for example by a long task, the game waits as well. The budgets for the play page take this into account.
- Look at this again if a game needs more than 30 commands or 20 states a second.

## Related requirements

This record supports `req:game-integration/fr-001`, `req:game-integration/fr-005`, `req:game-integration/fr-006`,
`req:game-integration/fr-019`, `req:game-server/fr-004`, `req:game-server/fr-007` and `req:game-server/fr-011`. They
are in the specifications [game-integration](../../../specs/006-game-integration/spec.md),
[game-server](../../../specs/022-game-server/spec.md).

## References

- [Stack: games](../stack.md#games)

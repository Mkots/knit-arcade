# ADR-0019 — Serve static applications and games from one Caddy with release directories

**Status** Accepted

**Date** 2026-12-25

**Scope** Games, sandbox and component catalog

**Supersedes** None

## Context

Each game is released on its own, as [ADR-0014](0014-build-and-deploy-each-game-independently.md) says, and has its own origin, as [ADR-0007](0007-deliver-games-as-cross-origin-iframes.md) says. A session can be open for hours and load files late.

## Decision

- One Caddy maps each host name to `<application>/current` in a shared volume. A release is a directory with the commit as its name, and `current` is a relative symbolic link that is replaced by a rename.
- The artifact of a static application is an image with its files and a small publisher. It runs once in the stack of the application, copies the files, compares them and switches the link. Caddy mounts the volume read-only.
- Hashed files are looked up in the current release first and then in an `assets` pool that keeps the hashed files of all kept releases. An open session therefore finds the files of its own release.
- Pages are always checked again, hashed files are cached for a year. Source maps are not published.
- The policy for embedding is per host name: a game allows only the origin of the platform, other applications allow none.
- Caddy also answers the name with www, because Pier cannot redirect a name.

## Alternatives

- **One container for each game**: a deployment would replace containers, and each costs memory.
- **Files from the object storage**: an atomic switch and the headers would need another part.
- **A path for each release**: the address of a game would change with each release.

## Consequences

A new game needs an entry in the Caddyfile, in the domains and in the list of manifests, which is a reviewed change. That change of the Caddyfile restarts Caddy; a release of a game does not. Two releases with the same hashed name must have the same content, which the publisher checks.

## Related requirements

The [specification](../../../specs/002-production-infrastructure/spec.md) asks for this in `req:production-infrastructure/fr-010`, `req:production-infrastructure/fr-019`, `req:production-infrastructure/fr-020`, `req:production-infrastructure/fr-021`, `req:production-infrastructure/fr-022`, `req:production-infrastructure/fr-023`, `req:production-infrastructure/fr-040`.

## References

- [Technology stack](../stack.md)

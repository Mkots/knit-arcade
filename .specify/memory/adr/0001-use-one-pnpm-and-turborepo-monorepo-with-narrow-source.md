# ADR-0001 — Use one pnpm and Turborepo monorepo with narrow source packages

**Status** Accepted

**Date** 2026-12-25

**Scope** Whole project

**Supersedes** None

## Context

Knit Arcade has a web application, an API, several games and code that they share. Games must stay independent, yet a
protocol change has to be made, tested and reviewed together with both of its ends. The brief of the project prescribes
pnpm and Turborepo.

## Decision

One repository holds everything, as a pnpm workspace whose tasks Turborepo runs:

- `apps/` has deployable platform applications, `games/` deployable games, `packages/` shared code, `tests/` the suites
  that need more than one package.
- Internal packages are called `@knit-arcade/*`, are linked with `workspace:*`, and export only what `exports` lists.
- Internal packages export their TypeScript source. Applications compile them as part of their own build, so there is no
  build order to maintain and no stale output.
- A package is created when something needs it. Planned games are documented locations, not empty packages.

## Alternatives

- **One repository per application.** Protocol changes would need releases and version bumps across repositories.
- **Nx.** Excluded by the approved stack. Turborepo covers the task graph that is needed.
- **Building each package to JavaScript.** Needed only for consumers outside of the repository. There are none.

## Consequences

Changes across packages are atomic, and types are always current. In return, each application pays for compiling the
packages that it uses, and an external consumer cannot install a package. Revisit this when the game SDK has to be
published to a registry, which needs a compiled build of `game-protocol` and `game-sdk`.

## Related requirements

This record supports `req:engineering-foundation/fr-001`, `req:engineering-foundation/fr-023` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [Stack: repository](../stack.md#repository)

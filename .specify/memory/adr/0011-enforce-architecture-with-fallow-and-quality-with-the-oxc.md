# ADR-0011 — Enforce architecture with Fallow and quality with the Oxc tools

**Status** Accepted

**Date** 2026-12-25

**Scope** Whole project

**Supersedes** None

## Context

Boundaries that only exist in a document erode. The brief prescribes Oxlint, Oxfmt, Fallow, Betterleaks and Lefthook, and
forbids a second lint ecosystem.

## Decision

- Oxlint checks code and Oxfmt formats it, both configured once in the root.
- Fallow checks dead code, dependencies, duplication, complexity, cycles and the allowed imports between zones. A rule pack
  forbids UI frameworks and game engines where they do not belong.
- A test plants a violation of each boundary and expects Fallow to report it. A boundary that is not enforced fails the
  build.
- Betterleaks looks for secrets in staged changes and in the history.

## Alternatives

- **ESLint with a boundaries plugin.** Excluded by the approved stack.
- **Only package dependencies as boundaries.** They do not stop a relative import or a wrong dependency declaration.

## Consequences

An unwanted import fails within seconds. A new application, game or package has to be assigned to a zone, because files outside
of all zones are reported.

## Related requirements

This record supports `req:engineering-foundation/fr-023`, `req:engineering-foundation/fr-026` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [Stack: quality](../stack.md#quality)

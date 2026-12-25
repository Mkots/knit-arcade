# ADR-0012 — Develop from specifications with Specknit

**Status** Accepted

**Date** 2026-12-25

**Scope** Whole project

**Supersedes** None

## Context

Knit Arcade is the public reference for Specknit. Readers have to be able to follow a requirement to its code, its test and the
result of a real run.

## Decision

- `specs/` has one directory for each feature, in the native format of Specknit. Its version is pinned and the same as that
  of the reporters.
- Every test configuration has its own source in [`specknit.toml`](../../../specknit.toml), so a suite that did not run is an
  error.
- Tasks that write reports are never cached by Turborepo.
- CI collects the reports of all jobs and lets `specknit gate` give one verdict.

## Alternatives

- **Issues and documents outside of the repository.** They cannot be checked against the code.
- **Tags without test results.** A tag proves that a test exists, not that it passed.

## Consequences

A change of behaviour starts in the specification and takes more steps than a change of code alone. Reviews of scenarios stay a
task for people. No agent records them.

## Related requirements

This record supports `req:engineering-foundation/fr-024`, `req:engineering-foundation/fr-025` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [Stack: testing](../stack.md#testing)

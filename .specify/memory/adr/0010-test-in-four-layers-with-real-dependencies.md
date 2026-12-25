# ADR-0010 — Test in four layers with real dependencies

**Status** Accepted

**Date** 2026-12-25

**Scope** Whole project

**Supersedes** None

## Context

The risks are at the seams: between browser windows, and between the API and its stores. Tests with stand-ins for these would
confirm the assumptions of their authors.

## Decision

| Layer | Tool | Subject |
|---|---|---|
| Unit | Vitest, next to the code | Logic of one package |
| Contract | Vitest, `tests/contract` | SDK and host against the protocol, without a browser |
| Integration | Vitest and Testcontainers, `tests/integration` | API and database with real PostgreSQL and Valkey |
| End to end | Playwright, `tests/e2e` | Running applications in a browser |

A further suite, `tests/tooling`, checks the rules of the repository itself. Tests wait for conditions and never for a fixed
time. Containers belong to one run and are removed after it. The Specknit reporters record each run.

## Alternatives

- **Mocked stores.** They hide errors in SQL, transactions and connection handling.
- **A shared test database.** Runs would influence each other.

## Consequences

Integration and end-to-end tests need Docker and take longer, so hooks do not run them on a commit. CI and `pnpm verify` always
do.

## Related requirements

This record supports `req:engineering-foundation/fr-025` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [Stack: testing](../stack.md#testing)

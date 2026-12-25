# ADR-0004 — Build the backend as a Hono modular monolith

**Status** Accepted

**Date** 2026-12-25

**Scope** apps/api

**Supersedes** None

## Context

The platform will have identity, wallet, progression, quests and more. They change together and share transactions. The brief
prescribes Hono and a modular monolith.

## Decision

`apps/api` is one Hono application.

- `src/modules/<capability>/` owns the routes and the logic of one business capability. Logic does not import Hono.
- The composition root creates connections and passes them to the modules as arguments.
- `packages/contracts` has the schemas of requests and responses that the web application shares.
- Every failure has the same envelope with a code, a message and the identifier of the request.

## Alternatives

- **Microservices.** They would replace local transactions with distributed ones, for no team or load that needs it.
- **A dependency injection framework.** Function arguments do the same and are checked by the compiler.

## Consequences

A purchase can debit a wallet and grant an item in one transaction. Module boundaries are a matter of review and static
analysis, not of the network. Revisit this if one capability needs to scale or to be released on its own.

## Related requirements

This record supports `req:engineering-foundation/fr-004`, `req:engineering-foundation/fr-005`, `req:engineering-foundation/fr-006`, `req:engineering-foundation/fr-009` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [Stack: backend](../stack.md#backend)

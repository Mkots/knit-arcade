# ADR-0005 — Keep authoritative data in PostgreSQL behind Kysely

**Status** Accepted

**Date** 2026-12-25

**Scope** packages/database, apps/api

**Supersedes** None

## Context

Balances, transactions and progression need durable, transactional storage with constraints. The brief prescribes
PostgreSQL, Kysely and kysely-codegen.

## Decision

- PostgreSQL is the authoritative store. `packages/database` owns the connection, the migrations and the generated types.
- Migrations are ordered TypeScript files, run by Kysely under its lock, and are never edited after they were merged.
- kysely-codegen generates the types from the migrated schema. The result is committed, and a check compares it with a
  freshly migrated database.
- An operation with more than one statement uses a transaction of Kysely. The function that starts it passes it on.

## Alternatives

- **Prisma or Drizzle.** Excluded by the approved stack. Kysely keeps SQL visible.
- **Types written by hand.** They would drift from the schema without anybody noticing.

## Consequences

Queries are checked against the real schema. Each schema change needs a migration and regenerated types, and the drift check
needs a running PostgreSQL. The principles for value-moving operations are in
[data.md](../../../docs/architecture/data.md).

## Related requirements

This record supports `req:engineering-foundation/fr-021`, `req:engineering-foundation/fr-022` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [Stack: data](../stack.md#data)

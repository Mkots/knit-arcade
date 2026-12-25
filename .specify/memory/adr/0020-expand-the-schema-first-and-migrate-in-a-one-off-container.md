# ADR-0020 — Expand the schema first and migrate in a one-off container

**Status** Proposed

**Date** 2026-12-25

**Scope** Database and releases

**Supersedes** None

## Context

Old and new code use the database at the same time during a release, and after a rollback the old code meets the new schema.

## Decision

- The image of the API has a second entry point for migrations. The deployment runs it once, before the applications, with its own database role. The lock of Kysely and the lock of the deployment exclude a second run.
- A migration only expands the schema. Removing something takes a second release, as [the rules for data](../../../docs/architecture/data.md) say.
- Each release records the migrations that it knows, and a migration that contracts the schema names itself as such. A rollback is refused if a later contracting migration was applied.
- Nothing in a deployment undoes a migration. The way back from a wrong one is a new migration or a restoration.

## Alternatives

- **Migrations at the start of the API**: a failure would be a crash loop, and the API would need rights to change the schema.
- **Down migrations**: they are hardly tested and lose data.

## Consequences

Removing a column takes two releases. In return, returning the applications is safe without touching data.

## Related requirements

The [specification](../../../specs/002-production-infrastructure/spec.md) asks for this in `req:production-infrastructure/fr-011`, `req:production-infrastructure/fr-012`, `req:production-infrastructure/fr-028`.

## References

- [Technology stack](../stack.md)

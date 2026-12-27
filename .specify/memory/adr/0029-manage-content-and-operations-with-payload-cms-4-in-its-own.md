# ADR-0029 — Manage content and operations with Payload CMS 4 in its own process

**Status** Proposed

**Date** 2026-12-27

**Scope** apps/cms

**Supersedes** None

## Context

The owner chose Payload CMS 4. Checked on 2026-12-27 in the npm registry and in the migration guide of the project:

- `latest` is 3.97.0. Version 4 is a public beta since 2026-10-09, now `4.0.0-beta.15` of 2026-12-16. No date for a stable release was found.
- Version 4 needs Node.js `^24.22.3 || >=26.13.1`, React 19.3.1 or later and Zod 4. The repository has all of them.
- `@payloadcms/tanstack-start` exists for version 4 only. It asks for Vite 8, TanStack Start `^1.169.1` and `@vitejs/plugin-rsc`. `@payloadcms/next` asks for Next.js 16.4.5 or later.
- The PostgreSQL adapter uses Drizzle and `pg` with a schema of its own. The adapter for S3 fits RustFS by its interface.

Not checked: the behaviour with TypeScript 7, the memory that the panel really needs, and RustFS with the adapter.

[ADR-0005](0005-keep-authoritative-data-in-postgresql-behind-kysely.md) stays in force for the schema `platform`. Drizzle is used by Payload only, and only in the schema `cms`.

## Decision

- `apps/cms` is a separate application with Payload 4 and the adapter for TanStack Start, so the repository keeps one web framework.
- It has the PostgreSQL schema `cms` and a role that cannot read `platform`. Media go to RustFS under `public/cms/` with a credential of their own.
- Administrators are accounts of the CMS and never players. Other parts of the repository do not import `apps/cms` or a package of Payload.
- The exact version is pinned. **Development may use the beta. Production needs a stable 4.x, or the explicit acceptance of the owner for a named beta.**
- The first task is a trial with exit criteria: it builds and type-checks beside TypeScript 7, runs its migrations in the schema `cms`, stores a file in RustFS, publishes on schedule, and stays below 640 MB.

## Alternatives

- **Payload 3.97**: stable today, but the owner chose version 4, and the change from 3 to 4 breaks much.
- **Payload 4 with Next.js**: the older and better tested adapter. It is the fallback if the trial fails because of the adapter, and would add Next.js to the stack.
- **Inside of the web application**: one process less, but the panel, its credentials and its failures would share the process with every visitor.
- **An own panel**: full control, and much code that shows nothing about the product.

## Consequences

- The stack gets Drizzle, GraphQL and React Server Components, only inside of `apps/cms`.
- Until a stable version exists, an update can break the CMS. Players do not notice, because of [ADR-0030](0030-publish-from-the-cms-as-versioned-commands-of-the-platform.md).
- With the Game Server, the limits for memory add up to about 4.8 of 5.4 GB. If the trial shows that this is too much, the server has to grow before the release.
- Look at this again when version 4 becomes stable, or if there is none by the time all other features are ready for production.

## Related requirements

This record supports `req:content-management/fr-001`, `req:content-management/fr-002`,
`req:content-management/fr-005`, `req:content-management/fr-007`, `req:content-management/fr-012`,
`req:content-management/fr-019` and `req:content-management/fr-020`. They are in the specification
[content-management](../../../specs/023-content-management/spec.md).

## References

- [Stack: web](../stack.md#web)
- [Migration guide of Payload 4](https://github.com/payloadcms/payload/blob/main/docs/migration-guide/v4.mdx)
- [Releases of Payload](https://github.com/payloadcms/payload/releases)

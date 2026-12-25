# ADR-0016 — Run production on one server with Docker Compose

**Status** Proposed

**Date** 2026-12-25

**Scope** Whole project

**Supersedes** None

## Context

The owner approved one VPS with 4 CPUs, 5.4 GB of memory and 59 GB of disk, Docker and Docker Compose. There are no players yet. The server may get other workloads later. PostgreSQL, Valkey and the applications are needed as [ADR-0005](0005-keep-authoritative-data-in-postgresql-behind-kysely.md) and [ADR-0006](0006-use-valkey-only-for-ephemeral-data-that-can-be-rebuilt.md) describe.

## Decision

One Compose stack for each lifecycle, defined in `infrastructure/stacks/` and run by Pier:

| Stack | Services |
|---|---|
| `knit-arcade-data` | PostgreSQL, Valkey |
| `knit-arcade-storage` | RustFS and its one-off setup |
| `knit-arcade-errors` | Rustrak |
| `knit-arcade-static` | Caddy |
| `knit-arcade-api` | one-off migrations, API |
| `knit-arcade-web` | web application |
| `knit-arcade-sandbox`, `knit-arcade-ui` | one-off publication of static files |
| `knit-arcade-jobs` | scheduled backups, one-off backups and restorations |

- PostgreSQL and Valkey listen only on their fixed address in the internal network `knit-arcade-data`, which only the API and the jobs join as well. This is needed because Pier connects every service to its shared network.
- Ports are bound to the loopback address only, where Pier needs one to route a domain.
- Each service has limits for memory and logs, a health check and a restart policy. The sum of the memory limits stays below the memory of the server.
- Images are pinned by digest. No operation uses a global Docker cleanup.
- Valkey keeps nothing on disk, has a password and evicts the least used keys. After a loss it starts empty.

## Alternatives

- **Kubernetes, K3s or Swarm**: more parts to operate than the platform has services, and excluded by the owner.
- **One stack for everything**: returning one application to its earlier release would touch the databases.
- **Several servers**: cost without a present need.

## Consequences

One server is one point of failure, and an update of Docker interrupts everything. An application has one instance, so replacing it interrupts it for a few seconds. Look at this again when the memory limits no longer fit, or when these interruptions are no longer acceptable.

## Related requirements

The [specification](../../../specs/002-production-infrastructure/spec.md) asks for this in `req:production-infrastructure/fr-001`, `req:production-infrastructure/fr-006`, `req:production-infrastructure/fr-007`, `req:production-infrastructure/fr-008`, `req:production-infrastructure/fr-013`, `req:production-infrastructure/fr-023`.

## References

- [Technology stack](../stack.md)

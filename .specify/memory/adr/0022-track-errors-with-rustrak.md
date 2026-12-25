# ADR-0022 — Track errors with Rustrak

**Status** Proposed

**Date** 2026-12-25

**Scope** All applications

**Supersedes** None

## Context

The owner asked for Rustrack. The only project found that fits, a self-hosted tracker with the protocol of Sentry, is spelled Rustrak (`rustrak/rustrak`, version 0.40.2, AGPL-3.0). It has not reached version 1.

## Decision

- One Rustrak with SQLite on its own volume. SQLite is enough for up to about a thousand events an hour, and keeps the error tracking independent of the platform database.
- A file declares the owner, the projects and their keys, so that the addresses for reports are known before the first start. Projects exist only for applications that exist.
- Telemetry and the use of trusted networks are off, and the retention is limited.
- The applications use the SDKs of Sentry for Node.js and React, only for errors and without tracing. A function of ours removes sensitive data before sending. Without an address, the SDK is off.
- Source maps are uploaded in CI and removed from the artifacts.

## Alternatives

- **Sentry self-hosted**: needs far more memory than the server has.
- **`@sentry/hono`**: its documentation recommends `@sentry/node` instead.
- **PostgreSQL for Rustrak**: more events than expected, and a shared failure.

## Consequences

Reports about a failure of the whole server are lost with it. Open defects in the mapping of source maps can show wrong names for Safari and Firefox. Back up before each update, because the version is below 1.

## Related requirements

The [specification](../../../specs/002-production-infrastructure/spec.md) asks for this in `req:production-infrastructure/fr-016`, `req:production-infrastructure/fr-017`, `req:production-infrastructure/fr-018`, `req:production-infrastructure/fr-040`.

## References

- [Technology stack](../stack.md)

# ADR-0021 — Store objects in a dedicated RustFS

**Status** Accepted

**Date** 2026-12-25

**Scope** Backups, releases and assets

**Supersedes** None

## Context

The owner chose RustFS as S3-compatible storage. Version 1.1.0 is marked as stable, and earlier versions have published vulnerabilities. It supports bucket policies, users with policies and one disk, which offers no redundancy.

## Decision

- One RustFS on one volume, with the console turned off. The endpoint is public under its own name, and services on the server use the internal network.
- Buckets: `knit-arcade-backups`, `knit-arcade-releases` and `knit-arcade-assets`. Only the prefix `public/` of the assets can be read without a credential.
- The tool `rc` of the RustFS project creates buckets, users and policies, and can be repeated. Each user has one bucket.
- Our own script enforces the retention, because it must keep the latest good backup, which a lifecycle rule does not know.

## Alternatives

- **MinIO or Garage**: excluded by the owner's choice.
- **Lifecycle rules for the retention**: they count days, and would remove the last backup after backups fail for long enough.

## Consequences

The project is young. Follow its advisories and raise the digest quickly. Never treat it as the only copy of a backup. The recommended memory for production clusters is far above that of this server, so its limit has to be observed.

## Related requirements

The [specification](../../../specs/002-production-infrastructure/spec.md) asks for this in `req:production-infrastructure/fr-014`, `req:production-infrastructure/fr-015`, `req:production-infrastructure/fr-032`, `req:production-infrastructure/fr-036`.

## References

- [Technology stack](../stack.md)

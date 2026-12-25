# ADR-0024 — Back up daily to RustFS and optionally to another place

**Status** Proposed

**Date** 2026-12-25

**Scope** PostgreSQL, Rustrak and assets

**Supersedes** None

## Context

Balances of players cannot be rebuilt. RustFS is on the same disk as the databases, and paid services need the consent of the owner. The backups of Pier do not cover a database inside a Compose stack.

## Decision

- The stack `knit-arcade-jobs` has a service that makes a backup every night: `pg_dump` for the platform, a consistent copy of the SQLite file of Rustrak, and the assets.
- Each backup has a manifest with checksums. It counts only after it was downloaded again and compared. The health of the service shows whether the latest good backup is younger than 26 hours.
- A backup or restoration on demand is a one-off service in the same stack, started through Pier. Its result is its exit code and its log.
- The retention is 7 daily, 4 weekly and 3 monthly backups, and never removes the latest good one.
- A second S3 endpoint can be configured. Without it, the status and the runbook say that a loss of the server is a loss of the backups.
- A restoration goes into an isolated database unless the target `production` is named, and that one saves the present state first.
- The definitions, the settings and the releases are in Git and GitHub, so they are not part of a backup.

## Alternatives

- **A timer on the host**: needs a script on the server beside Pier.
- **Continuous archiving of the write-ahead log**: loses minutes instead of a day, but is more to operate. Suitable once there is a wallet with real use.
- **Snapshots of the provider**: not consistent for the database, and cost money.

## Consequences

Up to a day of data can be lost, and with a loss of the disk all of it until another place is configured. The jobs can read all data, so they get a database role that can only read, and the restoration gets its own. Look at this again before feature wallet goes live.

## Related requirements

The [specification](../../../specs/002-production-infrastructure/spec.md) asks for this in `req:production-infrastructure/fr-030`, `req:production-infrastructure/fr-031`, `req:production-infrastructure/fr-032`, `req:production-infrastructure/fr-033`, `req:production-infrastructure/fr-034`, `req:production-infrastructure/fr-035`.

## References

- [Technology stack](../stack.md)

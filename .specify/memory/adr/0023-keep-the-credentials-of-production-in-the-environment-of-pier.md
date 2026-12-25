# ADR-0023 — Keep the credentials of production in the environment of Pier

**Status** Proposed

**Date** 2026-12-25

**Scope** Production

**Supersedes** None

## Context

Services need about a dozen credentials. The repository is public. Pier stores the environment of a stack encrypted, and writes it as a file that only root can read next to the stack.

## Decision

- Provisioning creates each missing credential from the random generator of the system and stores it in the environment of the stack that owns it. It never replaces one.
- A stack that needs the credential of another one gets a copy during the deployment. The list of credentials with owner, purpose and consumers is in the repository.
- GitHub has the token of Pier and the token for source maps, in the environment `production`. Pull requests have no access.
- Values are masked before the program does anything else with them, and are never part of a definition, a log or an artifact.
- Credentials are not backed up. A recovery provisions a new server with new ones and restores the data. A second place for backups is configured by the owner, who keeps its credential.
- A rotation is a command that names the credential.

## Alternatives

- **All secrets in GitHub**: GitHub does not show secrets again, and each one would have to be created by hand.
- **Files on the server**: would need another way than Pier to get there.
- **Vault**: another service to operate and to unseal.
- **Encrypted files in the repository**: a lost key would publish all past secrets.

## Consequences

Whoever has the token of Pier or root on the server can read everything. Credentials are visible in the environment of the containers, because Pier has no other way. After a recovery all sessions of the error tracking end.

## Related requirements

The [specification](../../../specs/002-production-infrastructure/spec.md) asks for this in `req:production-infrastructure/fr-004`, `req:production-infrastructure/fr-005`, `req:production-infrastructure/fr-015`, `req:production-infrastructure/fr-030`.

## References

- [Technology stack](../stack.md)

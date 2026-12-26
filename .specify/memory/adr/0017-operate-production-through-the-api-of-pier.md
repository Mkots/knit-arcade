# ADR-0017 — Operate production through the API of Pier

**Status** Superseded

**Date** 2026-12-25

**Scope** Production infrastructure

**Supersedes** None

**Superseded by** [ADR-0025](0025-deploy-the-applications-from-tags-through-pier.md)

## Context

The owner chose Pier as the deployment platform and rejected deployments over SSH. The source of version 1.9.0 and tests against a local installation show what its API does:

- Updating a stack runs Compose without stopping it first, waits for the dependencies between its services and answers with an error if one fails.
- Its own actions to redeploy, restart and roll back a stack stop it first or replace its definition.
- It has no lock against a second deployment. A token has all rights and does not expire.
- It connects every service to the network `pier-net`, and rewrites the definition line by line.

## Decision

- Pier owns the reverse proxy, the certificates, the domains, the stacks and their environment. The repository owns their definition and is the only source of it.
- A small TypeScript program in `infrastructure/operations/` calls the documented API to create and update stacks, domains and environments, and to read containers, logs and the disk. Nothing of Knit Arcade is installed on the server.
- A change of a stack is one update of its definition. The gate for readiness is part of the stack: a one-off service that waits until the application is healthy. If the update fails, the program sends the definition from before.
- The actions of Pier to redeploy, restart and roll back a stack are not used. The database of Pier is never changed.
- The API is called from GitHub Actions only. `pnpm infra:*` starts the workflow for everything that changes production.

## Alternatives

- **SSH with a restricted command**: a second controller beside Pier, and rejected by the owner.
- **Pier builds from the repository**: builds on the server, and does not know whether the checks passed.
- **Compose files beside Pier**: Pier would not know the services, and its panel would show half of the truth.

## Consequences

The token can do everything on the server through Pier, so it is only in the environment `production` of GitHub. Definitions use the block style of YAML, because the rewriting breaks the other one. A new version of Pier could change this behaviour, so the tests run against the installed version. If somebody changes a stack in the panel, the next deployment replaces the change.

## Related requirements

The [specification](../../../specs/002-production-infrastructure/spec.md) asks for this in `req:production-infrastructure/fr-003`, `req:production-infrastructure/fr-006`, `req:production-infrastructure/fr-010`, `req:production-infrastructure/fr-023`, `req:production-infrastructure/fr-026`, `req:production-infrastructure/fr-027`, `req:production-infrastructure/fr-029`, `req:production-infrastructure/fr-036`.

## References

- [Technology stack](../stack.md)

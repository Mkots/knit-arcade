# ADR-0018 — Build and deploy only what a published release names

**Status** Superseded

**Date** 2026-12-25

**Scope** CI and production

**Supersedes** None

**Superseded by** [ADR-0025](0025-deploy-the-applications-from-tags-through-pier.md)

## Context

The owner wants images to be built only when they publish a release on GitHub. Images must not be built on the server, and a deployment needs evidence that all checks passed for exactly this commit.

## Decision

- Pull requests and the main branch are checked. Neither publishes an image or changes production. Dockerfiles are validated there without building them.
- Publishing a release with a tag `v*` starts one workflow: it confirms that the commit is on `main` and that its checks passed, builds the affected images once, tests them, publishes them to GHCR and deploys them by digest.
- The release gets a manifest `release.json` with the commit and the digest of each application. Unaffected applications keep the entry of the release before. Turborepo decides what is affected; without a usable earlier manifest, all are built.
- A deployment compares the manifest with the running containers and updates what differs. Repeating it, continuing it after an interruption, and catching up after a failed one are therefore the same operation.
- A rollback deploys an application from the manifest of an earlier release. Nothing is built again.
- All operations that change production share one concurrency group and the environment `production`, which only admits `main` and tags `v*`. GitHub keeps the record of deployments.

## Alternatives

- **Deploying each merge into main**: rejected by the owner.
- **Watchtower or another controller on the server**: deploys without knowing whether the checks passed.
- **Building on the server**: excluded by the owner, and slow for the services beside it.

## Consequences

A defect in a Dockerfile that validation does not find appears only at the release, before anything is published. Releases stop while GitHub is unavailable; Pier can still restart what is deployed. A release marked as a draft does nothing.

## Related requirements

The [specification](../../../specs/002-production-infrastructure/spec.md) asks for this in `req:production-infrastructure/fr-005`, `req:production-infrastructure/fr-009`, `req:production-infrastructure/fr-023`, `req:production-infrastructure/fr-024`, `req:production-infrastructure/fr-025`, `req:production-infrastructure/fr-026`, `req:production-infrastructure/fr-027`, `req:production-infrastructure/fr-028`, `req:production-infrastructure/fr-029`, `req:production-infrastructure/fr-038`.

## References

- [Technology stack](../stack.md)

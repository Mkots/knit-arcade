# ADR-0025 — Deploy the applications from tags through Pier

**Status** Accepted

**Date** 2026-12-26

**Scope** Production infrastructure

**Supersedes** [ADR-0017](0017-operate-production-through-the-api-of-pier.md), [ADR-0018](0018-build-and-deploy-only-what-a-published-release-names.md)

## Context

Pier 1.10 can deploy a service from a tag of a Git repository. The owner wants to use this: GitHub builds the images, Pier deploys the tag, and the panel shows the history and can deploy each tag again. Images are still built only for a published release, and nothing is deployed over SSH.

The source of version 1.10.0 and tests against a local installation show:

- A stack that exists can be connected to a repository. It keeps its name, environment and domains. A deployment clones the tag, takes the Compose file from a directory, and replaces only the containers that differ.
- If the new version does not become healthy, the deployment is marked as failed and the broken version stays. Pier does not return to the one before.
- The webhook for a pushed tag reacts at once. It knows neither whether the checks passed nor whether the images exist. It skips a service whose automatic deployment is off.
- A second deployment of a stack replaces the first one in the records of Pier, but does not wait for it.
- Pier gives every service all credentials of its stack, unless the service has a setting `env_file` of its own.
- Updating a definition through the API works as before, also for a stack that is connected to a repository.

The Compose file in the tag of a release cannot name the digests of its images, because they are built after the tag exists.

## Decision

- Pier owns the reverse proxy, the certificates, the domains, the stacks and their environment. The repository owns their definition and is the only source of it. The database of Pier is never changed, and nothing of Knit Arcade is installed on the server.
- Pull requests and the main branch are checked, and neither publishes an image nor changes production. Publishing a release with a tag `v*` starts one workflow: it confirms that the commit is on `main` and that its checks passed, builds and tests the affected images once, and publishes them to GHCR. The manifest `release.json` names the commit and the digest of each application.
- The workflow then creates the tag `deploy/v*`. Its commit has no parent, names the commit of the release in its message, and contains only the complete Compose file of each application stack, with the images by digest.
- Every application stack is connected to this repository with the pattern `deploy/v*`, and its automatic deployment is off. The program in `infrastructure/operations/` asks Pier to deploy the tag, one stack after the other, and waits for the result.
- The gate for readiness stays a part of the stack: a one-off service that waits until the application is healthy. If a deployment fails, the program deploys the tag from before. A stack that never had one gets its definition from before.
- A rollback deploys the tag of an earlier release. An operator can do the same in the panel, without GitHub Actions.
- The stacks with data, storage, error tracking and the static server are not part of a release. They change through an update of their definition, as before.
- Operations that change production start in GitHub Actions, share one concurrency group and the environment `production`, which only admits `main` and tags `v*`. The panel is for looking, and for deploying a tag again.

## Alternatives

- **Pier deploys the tag `v*` itself**: its definition could only name the images by a tag that somebody can move, or by a version from the environment. With the latter, deploying an earlier tag again would start the present images.
- **Pier deploys as soon as a tag is pushed**: starts before the images exist, and without knowing whether the checks passed.
- **Pier builds the images**: rejected by the owner, and slow for the services beside it.
- **Sending definitions only, as before**: works, but the panel has no history and cannot deploy an earlier release.

## Consequences

- The repository gets a second tag for each release. Nobody creates or moves these by hand.
- A deployment in the panel is not in the concurrency group and does not return by itself. Migrations are a stack of their own, so an operator deploys `knit-arcade-migrations` before `knit-arcade-api`.
- Every service of an application stack needs `env_file: []`, or it would receive credentials that it does not need.
- Pier reads the repository without a login. If it becomes private, Pier needs one.
- Releases before the first one with such a tag can only be deployed after a tag was created for them.
- The token of Pier can do everything on the server, so it is only in the environment `production` of GitHub.
- A new version of Pier could change this behaviour, so the tests run against the installed version. If Pier learns to return after a failure, look at this again.

## Related requirements

The [specification](../../../specs/002-production-infrastructure/spec.md) asks for this in `req:production-infrastructure/fr-003`, `req:production-infrastructure/fr-005`, `req:production-infrastructure/fr-006`, `req:production-infrastructure/fr-009`, `req:production-infrastructure/fr-010`, `req:production-infrastructure/fr-023`, `req:production-infrastructure/fr-024`, `req:production-infrastructure/fr-025`, `req:production-infrastructure/fr-026`, `req:production-infrastructure/fr-027`, `req:production-infrastructure/fr-028`, `req:production-infrastructure/fr-029`, `req:production-infrastructure/fr-036`, `req:production-infrastructure/fr-038`, `req:production-infrastructure/fr-041`.

## References

- [Technology stack](../stack.md)
- [Pier 1.10.0](https://github.com/joveptesg/pier/tree/v1.10.0)

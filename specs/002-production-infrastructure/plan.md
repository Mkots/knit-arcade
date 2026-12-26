# Implementation Plan: Production Infrastructure

**Branch**: `claude/project-thread-dy3qmt` | **Date**: 2026-12-25 | **Spec**: [spec.md](./spec.md)

## Summary

Compose stacks on one server, owned by Pier and defined in this repository. A release that the owner publishes on GitHub builds the
affected images once and creates a deployment tag with the definitions. A small program lets Pier deploy this tag through its API. Tests run the same
program against a Pier in a container with its own Docker daemon.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26 for the operations, the jobs and the tests. Shell only inside of images

**Primary Dependencies**: Pier 1.10.0, Docker Compose, Caddy, RustFS with `rc`, Rustrak, `@sentry/node`, `@sentry/react`

**Storage**: PostgreSQL, Valkey, RustFS, SQLite of Rustrak

**Testing**: Vitest and Testcontainers in `tests/infrastructure`, Playwright for the check of production

**Target Platform**: Ubuntu 26.04 on x86-64

**Project Type**: Infrastructure of the workspace

**Performance Goals**: A static release without a failed request. A restoration within 5 minutes

**Constraints**: 5.4 GB of memory for everything. No build on the server, and none without a release. No open port besides 22, 80 and 443. No
deployment over SSH

**Stack and decisions**: [repository](../../.specify/memory/stack.md#repository), [platform](../../.specify/memory/stack.md#platform),
[web](../../.specify/memory/stack.md#web), [backend](../../.specify/memory/stack.md#backend),
[data](../../.specify/memory/stack.md#data), [testing](../../.specify/memory/stack.md#testing),
[quality](../../.specify/memory/stack.md#quality).
Accepted: [ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0006](../../.specify/memory/adr/0006-use-valkey-only-for-ephemeral-data-that-can-be-rebuilt.md),
[ADR-0007](../../.specify/memory/adr/0007-deliver-games-as-cross-origin-iframes.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0014](../../.specify/memory/adr/0014-build-and-deploy-each-game-independently.md).
Accepted by the owner on 2026-12-26, in place of 0017 and 0018:
[0025](../../.specify/memory/adr/0025-deploy-the-applications-from-tags-through-pier.md).
Accepted by the owner on 2026-12-25 with this feature:
[0016](../../.specify/memory/adr/0016-run-production-on-one-server-with-docker-compose.md),
[0017](../../.specify/memory/adr/0017-operate-production-through-the-api-of-pier.md),
[0018](../../.specify/memory/adr/0018-build-and-deploy-only-what-a-published-release-names.md),
[0019](../../.specify/memory/adr/0019-serve-static-applications-and-games-from-one-caddy-with.md),
[0020](../../.specify/memory/adr/0020-expand-the-schema-first-and-migrate-in-a-one-off-container.md),
[0021](../../.specify/memory/adr/0021-store-objects-in-a-dedicated-rustfs.md),
[0022](../../.specify/memory/adr/0022-track-errors-with-rustrak.md),
[0023](../../.specify/memory/adr/0023-keep-the-credentials-of-production-in-the-environment-of-pier.md),
[0024](../../.specify/memory/adr/0024-back-up-daily-to-rustfs-and-optionally-to-another-place.md).

**Scale/Scope**: 7 services, 4 applications, 1 server

## Constitution Check

| Principle | Result |
|---|---|
| I. Specification First | Pass. Specification, decisions and plan precede the code |
| II. Verification Is Evidence | Pass. A new expected source `infrastructure`. Facts about production are reported apart from the gate |
| III. Modular by Capability | Pass. The API stays one deployable unit |
| IV. Server Authority | Pass. Valkey can lose everything |
| V. Games Are Independent and Untrusted | Pass. Own origin, own release, `frame-ancestors` for each name |
| VI. Strict and Explicit TypeScript | Pass. Answers of Pier, manifests and settings are validated with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. The error SDK does not change what is rendered |

## Design

### Networks

| Network | Members | Leads to the internet |
|---|---|---|
| `pier-net` (of Pier) | Traefik and every service with a network, because Pier connects them itself | yes |
| `knit-arcade-data` | PostgreSQL, Valkey, API, migrations, jobs | no |

PostgreSQL and Valkey have a fixed address in `knit-arcade-data` and listen on nothing else, so a neighbour in `pier-net` finds no open
port. A service that Pier routes binds its port to `127.0.0.1`, which Pier needs to know the port.

### Memory limits

PostgreSQL 768 MB, Valkey 128 MB, RustFS 1024 MB, Rustrak 384 MB, web 384 MB, API 384 MB, Caddy 128 MB, jobs 384 MB. Together 3.5 GB,
which leaves room for Pier, the system and a migration.

### Release

The workflow `release.yml` starts when a release is published.

1. Confirm that the commit of the tag is on `main` and that the workflow CI passed for it.
2. Read the manifest of the release before, and ask Turborepo which applications changed since the commit of each entry.
3. Build these images, test their content, and publish them to GHCR.
4. Create the tag `deploy/<version>` with the definitions, and then attach `release.json` to the release. A run that stopped between both
   replaces the tag, because nothing was deployed from it yet.
5. Deploy, check production from outside, and record the result as a deployment of GitHub.

### Deployment

1. Check the token, the settings, the disk, the manifest and the deployment tag. Nothing has changed so far.
2. For each stack of each application: connect it to the repository, remember the tag that it deployed last, and ask Pier for the new one.
3. Pier replaces only the containers that differ, so an application whose definition is the same in both tags keeps running.
4. Pier starts it and waits for the one-off service `ready`, which waits for the health of the application. For the API, the migrations run
   before that in the stack `knit-arcade-migrations`; if they fail, the stack of the API is not touched.
5. If the deployment fails, deploy the tag from step 2 again, report the failure and stop. A stack that never had a tag gets its definition
   from before.

One-off services run again with each deployment. The migrations then find nothing to do, and a publisher finds its files complete.
The definitions of the infrastructure itself are sent through the API, and an unchanged one is not sent. The tasks of the jobs do the same
with the stack of the jobs, which works beside the connection to the repository.

### Migrations and rollback

`packages/database` exports the list of migrations, and each contracting one is marked with `contracts: true`. The runner takes a lock in
the database and stores the mark with each applied migration. An image that finds an applied migration it does not know continues if that
migration only expanded the schema, and stops if it contracted it. A rollback runs it as well, so a rollback that the schema does not
tolerate fails before the running API is replaced.

The migrations have a stack of their own, although the table of ADR-0016 lists them with the API. Compose replaces all containers of a stack
before it runs a one-off service, so in a common stack a failed migration stopped the running API, which FR-012 forbids.

### Static releases

An artifact is an image with the files and a small publisher. It runs once in the stack of the application, copies the files into a new
directory, compares them, adds hashed files to the pool `assets`, and replaces `current` with a rename. Caddy looks for a hashed file in `current` and then in the pool.

### Jobs

The image of the jobs has PostgreSQL for `pg_dump` and for the isolated restoration, `rc` for the object storage, and one bundled program for
Node.js. The stack `knit-arcade-jobs` always has the service `schedule`, whose health is the health of the backups. An operation on demand adds
the service `task` to the definition, waits until it ended, reads its output, and removes it again, so nothing can start it a second time.

### Reports of errors

Every application gets the address of its project from the environment, so one image fits every environment. The browser part of the web
application reads it from a `meta` element that the server renders, and a static application from `error-reports.json`, which its publisher
writes next to the page. `packages/error-reports` builds each report again from a list of what may leave: the message without what looks like
a credential or an address of a person, the stack, the release, the environment and the ID of the request.

The browser files name no source map and are published without them. The build keeps the maps apart as an artifact of the workflow for seven
days, and the deployment gives them to Rustrak. It reads the token for that from Pier, so GitHub does not need one of its own, other than
ADR-0023 expected. The repository is public, so the artifact reveals nothing. A lost map does not stop a
release.

### Images and pull requests

CI builds no image of an application. It checks the Dockerfiles with the checks of BuildKit and tests that they name a user without
rights, pinned bases and the committed lock file. What an image really contains is tested in `release.yml` between building and publishing.
The tests of the operations use small stand-ins for the applications.

### Check of production

`pnpm infra:smoke` runs in GitHub Actions, at the end of each release and on demand, because only there it can ask Pier for the state of the
services and the backups. It looks at every public name from outside of the server, and then uses the platform in a browser with Playwright.
Each check repeats for five minutes before it fails, because a new certificate and the first backup need a moment. It is no source of the
gate, because it depends on the outside world. Its own logic is tested against a local server.

A failed check does not return a release: the deployment itself already returned every application that did not become ready, and what is
left, such as a name, a certificate or another service, would not be repaired by an older image. The owner decides about a rollback.

## Project Structure

### Documentation (this feature)

```text
specs/002-production-infrastructure/
├── spec.md
├── edges.md
├── scenarios.md
├── plan.md
├── research.md
├── quickstart.md
├── tasks.md
└── contracts/
    ├── backups.md
    ├── domains.md
    └── operations.md
```

### Source Code (repository root)

```text
infrastructure/
├── docker/          # Dockerfiles, publisher of static files
├── stacks/          # definitions of the stacks
├── caddy/           # Caddyfile
├── errors/          # projects of the error tracking
├── games/           # manifests, local and production
├── operations/      # program that talks to Pier
└── jobs/            # backup and restoration
tests/infrastructure/ # Pier in a container, tests of the operations
tests/production/     # check of production
docs/infrastructure/  # runbooks
.github/workflows/    # ci.yml, release.yml, operations.yml
```

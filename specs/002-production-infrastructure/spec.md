# Feature Specification: Production Infrastructure

**Feature Branch**: `claude/project-thread-dy3qmt`

**Created**: 2026-12-25

**Status**: Draft

**Input**: The brief of the owner: implement, deploy, verify and document the complete production infrastructure of Knit Arcade on one
server, with backups, recovery and automated releases.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Provision the platform (Priority: P1)

An operator turns a prepared server into a complete Knit Arcade environment with one command.

**Why this priority**: Everything else runs on it, and it is the first step after the loss of the server.

**Independent Test**: Run the command twice on an empty environment and compare data, credentials and services.

**Acceptance Scenarios**:

1. **Given** a prepared server, **When** the operator provisions it, **Then** all services become healthy.
2. **Given** a provisioned server, **When** the operator repeats it, **Then** data, credentials and running services are unchanged.
3. **Given** too little disk space, **When** the operator provisions, **Then** nothing changes and the reason is named.

---

### User Story 2 - Use the platform in production (Priority: P1)

A visitor reaches each part of the platform under its own name, encrypted, and can open an embedded game.

**Why this priority**: It is the purpose of the environment.

**Independent Test**: Run the check of production against the public addresses.

**Acceptance Scenarios**:

1. **Given** a deployed platform, **When** a visitor opens the name with www over HTTP, **Then** they arrive at the HTTPS address without www.
2. **Given** a deployed platform, **When** a visitor opens the sandbox game, **Then** it connects.
3. **Given** the internet, **When** somebody tries to reach a data service, **Then** there is no open port.

---

### User Story 3 - Release a change (Priority: P1)

The owner publishes a release on GitHub, and only the affected applications are replaced. A merge alone builds and deploys nothing.

**Why this priority**: Frequent and safe releases are how the platform evolves.

**Independent Test**: Release one application and compare the start times of all others.

**Acceptance Scenarios**:

1. **Given** a merged change of one application, **When** the owner publishes a release, **Then** it is built and deployed, and the others keep running.
2. **Given** a failing migration, **When** a release is deployed, **Then** the previous release keeps serving.
3. **Given** a release that never becomes ready, **When** it is deployed, **Then** the previous one returns and the failure is reported.
4. **Given** a merged change without a release, **When** its checks passed, **Then** no image is built and production is unchanged.
5. **Given** two deployed releases, **When** an operator deploys the tag of the first one again in the panel of the deployment platform, **Then** exactly the images of the first one run.

---

### User Story 4 - Release a game on its own (Priority: P2)

The developer of a game publishes it without touching the platform or another game.

**Why this priority**: The independence of games is a principle of the platform.

**Independent Test**: Publish two releases while a session is open, then go back to the first.

**Acceptance Scenarios**:

1. **Given** an open session, **When** a new release is published, **Then** the session still loads its files.
2. **Given** an interrupted publication, **When** a visitor opens the game, **Then** they get the previous release.

---

### User Story 5 - Recover from a loss (Priority: P1)

An operator brings the data back after a deletion, a corruption or the loss of the server.

**Why this priority**: Balances and achievements of players cannot be rebuilt.

**Independent Test**: Back up, restore into an isolated database, and compare the content.

**Acceptance Scenarios**:

1. **Given** a backup, **When** it is restored in isolation, **Then** the content is equal.
2. **Given** a corrupted backup, **When** somebody restores it, **Then** it is refused before anything changes.

---

### User Story 6 - Notice and explain a failure (Priority: P2)

An operator sees what is broken, since which release, and whether the backups are current.

**Why this priority**: A failure that nobody sees lasts longer.

**Independent Test**: Cause a controlled error in each application and find it in the error tracking.

**Acceptance Scenarios**:

1. **Given** an unexpected error, **When** it happens, **Then** it appears with its release and without personal data.
2. **Given** the error tracking is down, **When** a visitor uses the platform, **Then** nothing changes for them.

---

### Edge Cases

- A deployment is interrupted midway: the previous release or the new one serves, and repeating the deployment completes it (FR-029, FR-020).
- Two deployments start at the same time: the second one waits or stops without a change (FR-026).
- Somebody deploys in the panel while a release is deployed: the deployment platform knows no lock, so the release reports a result that it does not know, and has to be repeated (FR-026).
- A tag is pushed without a deployment that asks for it: production is unchanged (FR-041).
- The repository does not answer, or has no such tag: the deployment fails, and the running release is untouched (FR-041).
- A migration fails: it is rolled back, and the previous release keeps serving (FR-012).
- A migration succeeds and the application then fails: the previous application returns and works with the newer schema, because migrations only expand it (FR-027, FR-028).
- The database is unavailable at the start: the backend starts, is not ready, and becomes ready without help (FR-008).
- The ephemeral store is unavailable at the start: as for the database (FR-013).
- The ephemeral store loses all data: nothing of a player is lost, and the platform becomes ready again (FR-013).
- The object storage is unavailable: the platform serves; backups fail visibly (FR-033).
- The error tracking is unavailable: the applications work, and reports are lost (FR-018).
- The disk is almost full: deployments and backups stop before they write (FR-039).
- The registry of images is unavailable: the deployment stops, and the running release is untouched (FR-027).
- The deployment platform is unavailable: the applications keep running, and a deployment stops without a change (FR-005).
- A tag is released whose commit is not on the main branch, or whose checks did not pass: nothing is built or deployed (FR-025).
- A secret is missing or empty: the deployment stops and names it (FR-005).
- The credentials of the deployment are no longer valid: the deployment fails before a change, and the running release is untouched (FR-005).
- A certificate cannot be issued: the other names keep working, and the check of production fails for this name (FR-037).
- A game uses a protocol version without support: the platform refuses the connection with a reason, as the foundation defines (FR-037).
- A game is released during an active session: the session loads its files from the earlier release (FR-021).
- Switching a static release fails: the current release stays (FR-020).
- A rollback meets a schema that the target does not tolerate: it is refused and names the migration (FR-028).
- A backup is corrupted: it is refused, and the one before it stays available (FR-031, FR-034).
- The removal of old backups fails: no other backup is removed, and the failure is visible (FR-032).
- Provisioning runs again: data, credentials and healthy services are unchanged (FR-003, FR-004).
- The server restarts: all services return without help (FR-008).
- Only a part of the services fails: the others keep running, and the status names the failed ones (FR-036).
- The whole server is lost: a new server is provisioned and restored from the copy at another place; without that copy the data is lost (FR-035).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Definition in the repository

`req:production-infrastructure/fr-001#1`

The repository MUST define every service, network, volume, route, schedule and script of production. Every image that production runs MUST be identified by its content, not only by a tag.

Needs: impl, test

#### FR-002: Checks before provisioning

`req:production-infrastructure/fr-002#1`

Provisioning MUST check the required tools, the free memory, the free disk space and the names in DNS before it changes anything. It MUST name every failed check, and MUST stop without a change if one fails.

Needs: impl, test

#### FR-003: Repeatable provisioning

`req:production-infrastructure/fr-003#1`

One command MUST provision the whole infrastructure on a prepared server. Repeating it MUST keep all data and credentials, and MUST NOT restart a healthy service whose definition is unchanged.

Needs: impl, test

#### FR-004: Lasting credentials

`req:production-infrastructure/fr-004#2`

Provisioning MUST create a separate random credential for each responsibility once, readable only by the administrators of the server and of the deployment platform. It MUST NOT replace an existing one. Rotation is a separate, explicit action.

Needs: impl, test

#### FR-005: Validated secrets and settings

`req:production-infrastructure/fr-005#1`

A deployment MUST stop before it changes anything if a required setting or secret is missing or empty. It MUST name each one without showing its value, and no output of a script may contain a secret.

Needs: impl, test, test:production-infrastructure/fr-005-pier, test:production-infrastructure/fr-005-token

#### FR-006: Private services

`req:production-infrastructure/fr-006#2`

Only the reverse proxy and remote administration may be reachable from the internet. No service may bind a port to a public address of the server. The database and the ephemeral store MUST only accept connections over a private network that holds nothing but the services that need them.

Needs: impl, test

#### FR-007: Dedicated resources

`req:production-infrastructure/fr-007#1`

All resources MUST carry the name of the project. No script may remove or change a container, network, volume or image that does not belong to the project.

Needs: impl, test

#### FR-008: Bounded resources

`req:production-infrastructure/fr-008#1`

Every service MUST have a limit for memory and for its logs, and MUST start again after a crash and after a restart of the server.

Needs: impl, test, test:production-infrastructure/fr-008-dependencies

#### FR-009: Minimal images

`req:production-infrastructure/fr-009#1`

Images of the applications MUST run without root rights, with a read-only file system, and MUST contain neither development dependencies nor secrets. They MUST be built from the committed lock file and never on the server.

Needs: impl, test

#### FR-010: Domains and encryption

`req:production-infrastructure/fr-010#1`

Every public name MUST be served over HTTPS with a valid certificate. HTTP MUST lead to HTTPS, and the name with www MUST lead permanently to the name without it, keeping path and query.

Needs: impl, test

#### FR-011: Separate database roles

`req:production-infrastructure/fr-011#1`

The application MUST use a database role that cannot change the schema. Migrations MUST use another role, and neither may be a superuser.

Needs: impl, test

#### FR-012: Migrations before the release

`req:production-infrastructure/fr-012#1`

A release that needs migrations MUST apply them before its applications start, in one run at a time. A failed migration MUST stop the deployment while the previous release keeps serving with unchanged data.

Needs: impl, test, test:production-infrastructure/fr-012-failure, test:production-infrastructure/fr-012-migrator

#### FR-013: Loss of the ephemeral store

`req:production-infrastructure/fr-013#1`

The ephemeral store MUST demand a password and MUST have a memory limit with eviction. After the loss of all its data, the platform MUST become ready again without help.

Needs: impl, test, test:production-infrastructure/fr-013-start

#### FR-014: Private and public objects

`req:production-infrastructure/fr-014#1`

The object storage MUST have a bucket for backups, one for releases and one for assets. An anonymous visitor MUST NOT be able to list or read backups and releases, and MUST only be able to read the public part of the assets.

Needs: impl, test

#### FR-015: Least privilege for objects

`req:production-infrastructure/fr-015#1`

Each user of the object storage MUST have its own credential that is limited to its bucket and its operations. The administrative credential MUST NOT be given to an application or to the backups.

Needs: impl, test

#### FR-016: Error reports

`req:production-infrastructure/fr-016#1`

An unexpected error in the backend, in the rendering, in the browser or in the game sandbox MUST be reported to a project of its own, with the environment and the commit of the release.

Needs: impl, test, test:production-infrastructure/fr-016-browser

#### FR-017: No sensitive data in reports

`req:production-infrastructure/fr-017#1`

An error report MUST NOT contain cookies, authorization headers, request bodies, tokens, credentials or addresses of players.

Needs: impl, test

#### FR-018: Error tracking is optional

`req:production-infrastructure/fr-018#1`

The applications MUST start and work while the error tracking is unavailable or not configured.

Needs: impl, test

#### FR-019: Static applications by name

`req:production-infrastructure/fr-019#1`

One static server MUST deliver each static application under its own origin, and MUST answer an unknown name without content of another application.

Needs: impl, test

#### FR-020: Atomic static release

`req:production-infrastructure/fr-020#1`

A static release MUST become visible in one step, only after all its files are complete. A failed or interrupted publication MUST leave the current release unchanged. Neither the static server nor another application may restart.

Needs: impl, test, test:production-infrastructure/fr-020-interrupted

#### FR-021: Sessions during a release

`req:production-infrastructure/fr-021#1`

Files of the previous static releases MUST stay available under their addresses after a new release, so that an open session can go on. At least the five latest releases MUST be kept.

Needs: impl, test

#### FR-022: Headers of static applications

`req:production-infrastructure/fr-022#1`

Pages MUST be checked for a newer version on each visit, and files with a hash in their name MUST be cacheable for a year. A game MUST only allow the origin of the platform to embed it, and other static applications MUST refuse to be embedded.

Needs: impl, test

#### FR-023: Independent deployments

`req:production-infrastructure/fr-023#1`

Deploying one application MUST NOT restart or rebuild another application or a data service.

Needs: impl, test

#### FR-024: Affected applications

`req:production-infrastructure/fr-024#2`

A release MUST build every application that a change since the release before affects, and MUST take over the unchanged images of all others. If that cannot be determined, it MUST build all. A deployment MUST replace every application whose running image differs from the release, also after an earlier deployment failed.

Needs: impl, test

#### FR-025: Verified and immutable releases

`req:production-infrastructure/fr-025#2`

Images MUST only be built and published for a release that the owner published on GitHub, from a commit of the main branch whose checks all passed. Production MUST only run images of such a release. A release MUST be identified by its version and the full commit, and its images by their digest. The images that were checked are the ones that are deployed.

Needs: impl, test, test:production-infrastructure/fr-025-refused

#### FR-026: One deployment at a time

`req:production-infrastructure/fr-026#2`

Two deployments, rollbacks or restorations that a release or an operation started MUST NOT run at the same time. The second one MUST wait or stop without a change. The deployment platform cannot hold back a deployment from its own panel, and the documentation MUST say so.

Needs: impl, test

#### FR-027: Automatic return

`req:production-infrastructure/fr-027#1`

If a new release does not become ready within its time limit, the deployment MUST bring back the previous release of that application and MUST report a failure.

Needs: impl, test, test:production-infrastructure/fr-027-schema, test:production-infrastructure/fr-027-registry

#### FR-028: Rollback

`req:production-infrastructure/fr-028#1`

An operator MUST be able to return each application to a kept release by one command. A rollback MUST be refused if the database has a migration that the target release does not tolerate.

Needs: impl, test, test:production-infrastructure/fr-028-schema

#### FR-029: Record of deployments

`req:production-infrastructure/fr-029#1`

Each deployment MUST leave a record of the application, commit, digest, time and result. After an interruption, repeating the deployment MUST lead to a complete state.

Needs: impl, test, test:production-infrastructure/fr-029-interrupted

#### FR-030: Scheduled backups

`req:production-infrastructure/fr-030#2`

The data of the platform, the data of the error tracking and the assets MUST be backed up every day without a person. A backup MUST NOT contain a credential of the infrastructure in readable form, and a recovery MUST NOT need one from the lost server.

Needs: impl, test

#### FR-031: Verified backups

`req:production-infrastructure/fr-031#1`

A backup MUST only count as successful after its checksum was compared and its content could be read back from the object storage.

Needs: impl, test, test:production-infrastructure/fr-031-corrupted

#### FR-032: Retention

`req:production-infrastructure/fr-032#1`

The latest 7 daily, 4 weekly and 3 monthly backups MUST be kept and older ones removed. The latest successful backup MUST never be removed, and a failed removal MUST NOT remove anything else.

Needs: impl, test, test:production-infrastructure/fr-032-failure

#### FR-033: Backup failures

`req:production-infrastructure/fr-033#1`

A failed backup, and a latest successful backup that is older than 26 hours, MUST be visible in the status and MUST make the check of production fail.

Needs: impl, test, test:production-infrastructure/fr-033-storage

#### FR-034: Safe restoration

`req:production-infrastructure/fr-034#1`

A backup MUST be restorable into an isolated database. A restoration into production MUST name its target explicitly and MUST save the present state first. A corrupted backup MUST be refused before anything changes.

Needs: impl, test, test:production-infrastructure/fr-034-refused

#### FR-035: Copy at another place

`req:production-infrastructure/fr-035#1`

An operator MUST be able to configure a second object storage at another place, to which each successful backup is copied. Without it, the status MUST say that the backups do not survive the loss of the server.

Needs: impl, test, test:production-infrastructure/fr-035-recovery

#### FR-036: Status

`req:production-infrastructure/fr-036#1`

One command MUST show the state of every service, the deployed releases, the use of the disk and the object storage, and the age of the latest backup, without changing anything.

Needs: impl, test, test:production-infrastructure/fr-036-failure

#### FR-037: Check of production

`req:production-infrastructure/fr-037#1`

One command MUST check the names, certificates, redirects, pages, readiness, object storage, error tracking and the connection of an embedded game against the real addresses, without changing data of players.

Needs: impl, test, test:production-infrastructure/fr-037-certificate

#### FR-038: Checks of proposed changes

`req:production-infrastructure/fr-038#1`

A proposed change MUST be checked for valid container, routing and workflow definitions, and MUST NOT get access to a secret of production.

Needs: impl, test

#### FR-039: Protection of the disk

`req:production-infrastructure/fr-039#1`

A deployment and a backup MUST stop before they write if less than 10 percent or less than 5 GB of the disk is free, and MUST say so.

Needs: impl, test

#### FR-040: Private source maps

`req:production-infrastructure/fr-040#1`

Source maps of the applications MUST NOT be reachable for visitors.

Needs: impl, test

#### FR-041: Deployment from a tag

`req:production-infrastructure/fr-041#1`

Each release MUST leave a tag in the repository that contains the complete definition of every application, with its images by digest. The deployment platform MUST deploy the applications from this tag, MUST show it in its history, and MUST be able to deploy an earlier one again with the same images. A pushed tag alone MUST NOT change production. If the tag cannot be read, the running release MUST be untouched.

Needs: impl, test, test:production-infrastructure/fr-041-tag, test:production-infrastructure/fr-041-push, test:production-infrastructure/fr-041-missing

### Key Entities

- **Release**: A version that the owner published, with a manifest that names the commit and the image of each application.
- **Deployment tag**: A tag that belongs to a release and holds the definitions that production runs.
- **Deployment**: The attempt to make a release current. It has a time and a result.
- **Backup**: A copy of one kind of data at one time, with a checksum. It is daily, weekly or monthly.
- **Credential**: A secret with one purpose and one owner.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Release without interruption

`req:production-infrastructure/sc-001#1`

While a static application is released repeatedly, no request for its page fails.

Needs: test

#### SC-002: Restoration in time

`req:production-infrastructure/sc-002#1`

A backup of the platform database is restored into an isolated database within 5 minutes, with equal content.

Needs: test

### Outcomes Checked by Hand

- **Recovery of a server**: with a copy of the backups at another place, an operator follows the runbook and has a working platform on a
  new server within 2 hours.
- **Production**: the check of production passes against the real addresses. A passing gate of this repository does not show that.

## Assumptions

- The server has a container runtime and the approved deployment platform. The owner prepares both, creates the administrator and provides
  the token for its API. The token has all rights of the platform, because it knows no smaller ones.
- The owner controls DNS. The infrastructure only reads it.
- One server is accepted: its failure interrupts the platform. Backups on the same server do not survive its loss.
- The web application, the backend, the game sandbox and the component catalog exist. No game exists yet, so there is no origin, error
  project or content for one until its feature creates it.
- Up to one day of data can be lost in a recovery, because backups are daily.
- Paid services, a second server and a monitoring system are out of scope.

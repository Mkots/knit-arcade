# Tasks: Production Infrastructure

**Input**: Design documents from `/specs/002-production-infrastructure/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task.

## Phase 1: Setup

- [X] T001 Add the packages infrastructure/operations/package.json, infrastructure/jobs/package.json and tests/infrastructure/package.json with their settings for TypeScript and Vitest, and list them in pnpm-workspace.yaml
- [X] T002 Add the zones of the new packages to fallow.toml, the source `infrastructure` to specknit.toml and the commands `infra:*` to package.json

## Phase 2: Foundational

- [X] T003 [P] Build Pier in a container with its own Docker daemon and a local registry in tests/infrastructure/src/pier/, from the pinned binary of the installed version
- [X] T004 [P] Write the client of the API of Pier with validated answers in infrastructure/operations/src/pier.ts
- [X] T005 [P] Write the inventory of stacks, applications, domains and credentials in infrastructure/operations/src/inventory.ts
- [X] T006 Write the update of a stack with the return to the definition before in infrastructure/operations/src/update-stack.ts (`req:production-infrastructure/fr-027#1`) (tag)

## Phase 3: User Story 1 - Provision the platform (P1)

**Goal**: One command provides every service. **Independent test**: run it twice on an empty Pier.

- [X] T007 [P] [US1] Define PostgreSQL with its roles, and Valkey, in infrastructure/stacks/data.yaml and infrastructure/docker/ (`req:production-infrastructure/fr-006#2`, `req:production-infrastructure/fr-011#1`, `req:production-infrastructure/fr-013#1`) (tag)
- [X] T008 [P] [US1] Define RustFS with buckets, users and policies in infrastructure/stacks/storage.yaml (`req:production-infrastructure/fr-014#1`, `req:production-infrastructure/fr-015#1`) (tag)
- [X] T009 [P] [US1] Define Rustrak with its projects in infrastructure/stacks/errors.yaml
- [X] T010 [US1] Create missing credentials, mask them, and check settings in infrastructure/operations/src/credentials.ts and infrastructure/operations/src/settings.ts (`req:production-infrastructure/fr-004#2`, `req:production-infrastructure/fr-005#1`) (tag)
- [X] T011 [US1] Check the prerequisites and the disk in infrastructure/operations/src/preflight.ts (`req:production-infrastructure/fr-002#1`, `req:production-infrastructure/fr-039#1`) (tag)
- [X] T012 [US1] Provision stacks and domains in infrastructure/operations/src/bootstrap.ts (`req:production-infrastructure/fr-003#1`, `req:production-infrastructure/fr-007#1`) (tag)
- [X] T013 [US1] Test definitions, names, limits, ports and pinned images in tests/infrastructure/src/definitions.test.ts (`req:production-infrastructure/fr-001#1`, `req:production-infrastructure/fr-007#1`, `req:production-infrastructure/fr-008#1`) (tag)
- [X] T014 [US1] Test provisioning, repetition, credentials, isolation, roles, storage and restart in tests/infrastructure/src/bootstrap.test.ts (`req:production-infrastructure/fr-002#1`, `req:production-infrastructure/fr-003#1`, `req:production-infrastructure/fr-004#2`, `req:production-infrastructure/fr-005#1`, `req:production-infrastructure/fr-006#2`, `req:production-infrastructure/fr-011#1`, `req:production-infrastructure/fr-013#1`, `req:production-infrastructure/fr-014#1`, `req:production-infrastructure/fr-015#1`, `req:production-infrastructure/fr-039#1`) (tag)

## Phase 4: User Story 3 - Release a change (P1)

**Goal**: A published release replaces what it affects. **Independent test**: release one application and compare the start times of the others.

- [X] T015 [P] [US3] Write the Dockerfiles of web, API, static applications and jobs in infrastructure/docker/, and test their rules in tests/infrastructure/src/images.test.ts (`req:production-infrastructure/fr-009#1`, `req:production-infrastructure/fr-040#1`) (tag)
- [X] T016 [P] [US3] Mark contracting migrations and check the schema in packages/database/src/migrate.ts, with the entry apps/api/src/migrate.ts (`req:production-infrastructure/fr-012#1`, `req:production-infrastructure/fr-028#1`) (tag)
- [X] T017 [P] [US3] Define the stacks of the API and the web application in infrastructure/stacks/migrations.yaml, infrastructure/stacks/api.yaml and infrastructure/stacks/web.yaml (`req:production-infrastructure/fr-008#1`) (tag)
- [X] T018 [US3] Write the manifest and the selection of affected applications in infrastructure/operations/src/release.ts, with tests beside it (`req:production-infrastructure/fr-024#2`, `req:production-infrastructure/fr-025#2`) (tag)
- [X] T019 [US3] Deploy and roll back in infrastructure/operations/src/deploy.ts (`req:production-infrastructure/fr-023#1`, `req:production-infrastructure/fr-029#1`) (tag)
- [X] T020 [US3] Test deployment, failed migration, failed release, registry, rollback and independence in tests/infrastructure/src/deploy.test.ts, rollback.test.ts and return-api.test.ts (`req:production-infrastructure/fr-012#1`, `req:production-infrastructure/fr-023#1`, `req:production-infrastructure/fr-027#1`, `req:production-infrastructure/fr-028#1`, `req:production-infrastructure/fr-029#1`) (tag)
- [X] T021 [US3] Build, test, publish and deploy in .github/workflows/release.yml, and start all other operations in .github/workflows/operations.yml (`req:production-infrastructure/fr-026#2`) (tag)
- [X] T022 [US3] Validate Dockerfiles, stacks and workflows in .github/workflows/ci.yml, and test triggers, permissions and concurrency in tests/tooling/src/workflows.test.ts (`req:production-infrastructure/fr-025#2`, `req:production-infrastructure/fr-026#2`, `req:production-infrastructure/fr-038#1`) (tag)

## Phase 5: User Story 4 - Release a game on its own (P2)

**Goal**: Static applications are switched in one step. **Independent test**: publish twice while a page is open.

- [X] T023 [P] [US4] Write the publisher in infrastructure/docker/publish.sh (`req:production-infrastructure/fr-020#1`, `req:production-infrastructure/fr-021#1`) (tag)
- [X] T024 [P] [US4] Configure names, headers and the redirect in infrastructure/stacks/static.yaml (`req:production-infrastructure/fr-010#1`, `req:production-infrastructure/fr-019#1`, `req:production-infrastructure/fr-022#1`) (tag)
- [X] T025 [US4] Test names, headers, source maps, switching, open sessions and constant requests in tests/infrastructure/src/static.test.ts (`req:production-infrastructure/fr-010#1`, `req:production-infrastructure/fr-019#1`, `req:production-infrastructure/fr-020#1`, `req:production-infrastructure/fr-021#1`, `req:production-infrastructure/fr-022#1`, `req:production-infrastructure/fr-040#1`, `req:production-infrastructure/sc-001#1`) (tag)

## Phase 6: User Story 5 - Recover from a loss (P1)

**Goal**: Backups that are known to work. **Independent test**: back up, damage, restore.

- [X] T026 [US5] Create, verify and copy backups, and enforce the retention, in infrastructure/jobs/src/backup.ts and infrastructure/jobs/src/retention.ts (`req:production-infrastructure/fr-030#2`, `req:production-infrastructure/fr-031#1`, `req:production-infrastructure/fr-032#1`, `req:production-infrastructure/fr-035#1`) (tag)
- [X] T027 [US5] Restore into an isolated database or into production in infrastructure/jobs/src/restore.ts (`req:production-infrastructure/fr-034#1`) (tag)
- [X] T028 [US5] Define the schedule and its health in infrastructure/stacks/jobs.yaml and infrastructure/jobs/src/schedule.ts (`req:production-infrastructure/fr-033#1`) (tag)
- [X] T029 [US5] Test backup, damage, retention, failure, restoration and recovery in tests/infrastructure/src/backup.test.ts, restore.test.ts, recovery.test.ts and retention.test.ts (`req:production-infrastructure/fr-030#2`, `req:production-infrastructure/fr-031#1`, `req:production-infrastructure/fr-032#1`, `req:production-infrastructure/fr-033#1`, `req:production-infrastructure/fr-034#1`, `req:production-infrastructure/fr-035#1`, `req:production-infrastructure/sc-002#1`) (tag)

## Phase 7: User Story 6 - Notice and explain a failure (P2)

**Goal**: Errors and state are visible. **Independent test**: cause an error in each application.

- [X] T030 [P] [US6] Report errors of the API in apps/api/src/error-reports.ts (`req:production-infrastructure/fr-016#1`, `req:production-infrastructure/fr-017#1`, `req:production-infrastructure/fr-018#1`) (tag)
- [X] T031 [P] [US6] Report errors of the web application in apps/web/src/features/error-reports/, and of the sandbox in apps/game-sandbox/src/error-reports.ts
- [X] T032 [P] [US6] Show the state in infrastructure/operations/src/status.ts, and test it in tests/infrastructure/src/backup.test.ts (`req:production-infrastructure/fr-036#1`) (tag)
- [X] T033 [US6] Test reports, scrubbing and an unavailable tracker in tests/infrastructure/src/errors.test.ts and tests/e2e/src/error-reports.spec.ts (`req:production-infrastructure/fr-016#1`, `req:production-infrastructure/fr-017#1`, `req:production-infrastructure/fr-018#1`) (tag)

## Phase 8: User Story 2 - Use the platform in production (P1)

**Goal**: Everything works under its public name. **Independent test**: the check of production.

- [X] T034 [US2] Write the check of production in tests/production/, and test its logic in tests/infrastructure/src/smoke.test.ts (`req:production-infrastructure/fr-037#1`) (tag)
- [X] T035 [US2] Provision production, publish the first release and run the check against the real addresses

## Phase 9: Polish

- [X] T036 [P] Write docs/infrastructure/, and update docs/architecture/overview.md, README.md, SECURITY.md and .specify/memory/stack.md
- [x] T037 Review assertions, architecture and security independently, and resolve the findings
- [ ] T038 Follow quickstart.md, and restore a backup of production into an isolated database
- [x] T039 Run all tests, `specknit lint`, `specknit trace` and `specknit gate` until each exits 0

## Phase 10: Deployment from tags

**Goal**: Pier deploys the tag of a release. **Independent test**: deploy two tags, and then the first one again as the panel does.

- [x] T040 [US3] Record the decision in .specify/memory/adr/0025-deploy-the-applications-from-tags-through-pier.md, and get the answer of the owner
- [X] T041 [US3] Create the deployment tag in infrastructure/operations/src/deployment-tag.ts, and keep credentials away from services that do not need them in infrastructure/stacks/ (`req:production-infrastructure/fr-041#1`) (tag)
- [X] T042 [US3] Deploy, return and roll back by tag in infrastructure/operations/src/deploy.ts and infrastructure/operations/src/pier.ts (`req:production-infrastructure/fr-041#1`)
- [X] T043 [US3] Test tags, a pushed tag, a missing tag and the panel in tests/infrastructure/src/deploy.test.ts, rollback.test.ts and tests/infrastructure/src/commands.test.ts (`req:production-infrastructure/fr-041#1`) (tag)
- [X] T044 [US3] Describe tags in docs/infrastructure/, and show the deployed tag in the status
- [ ] T045 [US3] Deploy production from a tag, and deploy an earlier tag again

## Dependencies

- Setup and the foundational phase come first. Story 1 provides the services that all others use, so it precedes them.
- Story 3 needs the inventory and the stacks of story 1. Stories 4, 5 and 6 are independent of each other.
- Story 2 comes last, because it is the check of everything in production.

## Smallest useful delivery

Stories 1 and 3: a platform that can be provisioned and released. Backups follow before there is data of players.

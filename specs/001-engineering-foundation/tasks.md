# Tasks: Engineering Foundation

**Input**: Design documents from `/specs/001-engineering-foundation/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task.

## Phase 1: Setup

- [X] T001 Pin tools and dependencies in package.json, pnpm-workspace.yaml and pnpm-lock.yaml (`req:engineering-foundation/fr-001#1`) (tag)
- [X] T002 Create the shared compiler settings in packages/typescript-config/base.json
- [X] T003 [P] Configure lint and format in .oxlintrc.json and .oxfmtrc.json
- [X] T004 [P] Define tasks and caching in turbo.json, and prove the caching in tests/tooling/src/tasks.test.ts (`req:engineering-foundation/fr-024#1`) (tag)
- [X] T005 [P] Define local services in compose.yaml and infrastructure/docker/valkey.conf (`req:engineering-foundation/fr-002#1`) (tag)

## Phase 2: Foundational

- [X] T006 [P] Write the HTTP schemas in packages/contracts/src/index.ts
- [X] T007 [P] Write the protocol schemas in packages/game-protocol/src/index.ts, and unit tests in packages/game-protocol/src/index.test.ts
- [X] T008 [P] Declare the sources of evidence in specknit.toml, and prove completeness in tests/tooling/src/evidence.test.ts (`req:engineering-foundation/fr-025#1`) (tag)

## Phase 3: User Story 1 - Start working on the project (P1)

**Goal**: A clean checkout becomes a working environment. **Independent test**: the quickstart.

- [X] T009 [P] [US1] Test the agreement of tool versions in tests/tooling/src/toolchain.test.ts (`req:engineering-foundation/fr-001#1`) (tag)
- [X] T010 [P] [US1] Test the local services in tests/integration/src/infrastructure.test.ts (`req:engineering-foundation/fr-002#1`) (tag)
- [X] T011 [P] [US1] Validate the settings of the API in apps/api/src/config.ts, with tests in apps/api/src/config.test.ts (`req:engineering-foundation/fr-003#1`) (tag)

## Phase 4: User Story 2 - Reach a running platform (P1)

**Goal**: Start page, health and shutdown. **Independent test**: open the start page with and without a database.

- [X] T012 [US2] Implement liveness, readiness and errors in apps/api/src/app.ts and apps/api/src/modules/health/ (`req:engineering-foundation/fr-004#1`, `req:engineering-foundation/fr-005#1`, `req:engineering-foundation/fr-009#1`) (tag)
- [X] T013 [US2] Implement start and shutdown in apps/api/src/main.ts and apps/api/src/shutdown.ts (`req:engineering-foundation/fr-006#1`) (tag)
- [X] T014 [P] [US2] Test health with real services in tests/integration/src/health.test.ts (`req:engineering-foundation/fr-004#1`, `req:engineering-foundation/fr-005#1`) (tag)
- [X] T015 [P] [US2] Test the shutdown of the process in tests/integration/src/shutdown.test.ts (`req:engineering-foundation/fr-006#1`) (tag)
- [X] T016 [P] [US2] Build theme, button and story in packages/ui/src/ (`req:engineering-foundation/fr-008#1`) (tag)
- [X] T017 [US2] Build the start page in apps/web/src/routes/index.tsx and apps/web/src/features/platform-status/ (`req:engineering-foundation/fr-007#1`) (tag)
- [X] T018 [US2] Test the start page, its accessibility and the button in tests/e2e/src/start-page.spec.ts and tests/e2e/src/button.spec.ts (`req:engineering-foundation/fr-007#1`, `req:engineering-foundation/fr-008#1`, `req:engineering-foundation/sc-002#1`) (tag)

## Phase 5: User Story 3 - Connect an independent game (P1)

**Goal**: A frame from another origin is connected. **Independent test**: open `/play/sandbox`.

- [X] T019 [US3] Write the contract tests in tests/contract/src/connection.test.ts (`req:engineering-foundation/fr-010#1`, `req:engineering-foundation/fr-011#1`, `req:engineering-foundation/fr-012#1`, `req:engineering-foundation/fr-013#1`, `req:engineering-foundation/fr-014#1`, `req:engineering-foundation/fr-015#1`, `req:engineering-foundation/fr-016#1`, `req:engineering-foundation/fr-017#1`, `req:engineering-foundation/fr-018#1`, `req:engineering-foundation/fr-020#1`) (tag)
- [X] T020 [P] [US3] Implement the end of the game in packages/game-sdk/src/index.ts (`req:engineering-foundation/fr-015#1`, `req:engineering-foundation/fr-016#1`) (tag)
- [X] T021 [P] [US3] Implement the end of the platform in packages/game-host/src/connection.ts and packages/game-host/src/session.ts (`req:engineering-foundation/fr-010#1`, `req:engineering-foundation/fr-013#1`, `req:engineering-foundation/fr-018#1`) (tag)
- [X] T022 [P] [US3] Build the sandbox in apps/game-sandbox/src/main.ts (depends on T020)
- [X] T023 [US3] Read manifests at run time in apps/web/src/features/game-frame/ and apps/web/src/routes/play.$gameId.tsx (`req:engineering-foundation/fr-019#1`) (tag)
- [X] T024 [US3] Test the connection in a browser in tests/e2e/src/game-connection.spec.ts (`req:engineering-foundation/fr-010#1`, `req:engineering-foundation/fr-012#1`, `req:engineering-foundation/fr-018#1`, `req:engineering-foundation/fr-019#1`, `req:engineering-foundation/sc-001#1`) (tag)

## Phase 6: User Story 4 - Change the database safely (P2)

**Goal**: Migrations and types. **Independent test**: migrate an empty database twice.

- [X] T025 [US4] Implement connection and migrations in packages/database/src/ (`req:engineering-foundation/fr-021#1`) (tag)
- [X] T026 [US4] Generate and verify types with packages/database/scripts/codegen.ts (`req:engineering-foundation/fr-022#1`) (tag)
- [X] T027 [US4] Test both in tests/integration/src/database.test.ts (`req:engineering-foundation/fr-021#1`, `req:engineering-foundation/fr-022#1`) (tag)

## Phase 7: User Story 5 - Keep the rules without remembering them (P2)

**Goal**: Broken rules fail a check. **Independent test**: plant violations.

- [X] T028 [P] [US5] Configure zones and rules in fallow.toml and tools/fallow-rules.jsonc, with planted violations in tests/tooling/src/boundaries.test.ts (`req:engineering-foundation/fr-023#1`) (tag)
- [X] T029 [P] [US5] Configure the secret scan in .betterleaks.toml, with a planted secret in tests/tooling/src/secrets.test.ts (`req:engineering-foundation/fr-026#1`) (tag)
- [X] T030 [P] [US5] Configure hooks in lefthook.yml
- [X] T031 [P] [US5] Configure CI in .github/workflows/ci.yml and updates in .github/dependabot.yml

## Phase 8: Polish

- [X] T032 [P] Write README.md, CONTRIBUTING.md, SECURITY.md, AGENTS.md and docs/
- [X] T033 Review the assertions and the architecture independently, and resolve the findings
- [X] T034 Follow quickstart.md from a clean checkout
- [X] T035 Run all tests, `specknit lint`, `specknit trace` and `specknit gate` until each exits 0
- [X] T036 Demand code and tests only of requirements that are not marked as not implemented in tests/tooling/src/specification.ts (`req:engineering-foundation/fr-027#1`) (tag)

## Dependencies

- Setup and the foundational phase come first. The stories 1, 2 and 4 are independent of each other. The browser tests of story 3 need the web
  application of story 2.
- Within a story, tests are written against the contracts before the code is finished.

## Smallest useful delivery

Stories 1 and 2: a running platform without games.

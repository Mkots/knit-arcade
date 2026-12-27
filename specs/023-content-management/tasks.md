# Tasks: Content Management and Administration

**Input**: Design documents from `/specs/023-content-management/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. A test is written first and has to fail before its implementation.

## Prerequisites

| From | What | Needed | Earlier start with |
|---|---|---|---|
| Owner | Acceptance of ADR-0029, ADR-0030 and the amendment 2.0.0 of the constitution | Before T001 | Nothing. The trial alone may run before, because it changes no code of the repository |
| 003 player-identity | `findAccount`, `blockAccount`, `unblockAccount` | At run time, for user story 3 | Stand-in of `AdminOperations` in the tests |
| 003 player-identity | `AccountParticipant` | At run time, for the deletion in user story 6 | The test calls the function in a transaction of its own |
| 007 game-sessions | `sessionsForAdmin`, and its use of `requirePartOpen` | At run time, for user stories 3 and 5 | The same, and a stand-in for an action that asks for a part |
| 008 wallet | `adjustBalance`, `transactionsForAdmin`, `balances` | At run time, for user story 3 | The same |
| 021 tournaments | `cancelTournament` | At run time, for user story 3 | The same |
| 011 progression | `levelOf` | At run time, for user story 3 | The same |
| 005, 011 to 015, 021, 024, 026 | Schema of the document and `applyDefinition` of each kind | At run time, for the kind | The kind `settings`, which belongs to this feature, and a stand-in kind in the tests |
| 010, 015 | Their use of `requirePartOpen` | At run time | Nothing depends on it here |

The other features need T003, T004, T007 and the module `administration` of user story 1 from this one. They can start with the [contract](contracts/publications.md) before that.

## Phase 1: Setup

**Purpose**: Know that Payload 4 works here, and create the application.

- [X] T001 Carry out the trial with the 6 criteria of [plan.md](plan.md#trial-before-everything-else) outside of the repository, and write the results and the pinned version into specs/023-content-management/research.md. Stop and ask the owner if it fails
- [X] T002 Create apps/cms/package.json, apps/cms/tsconfig.json, apps/cms/vite.config.ts and apps/cms/vitest.config.ts, add the pinned packages to pnpm-workspace.yaml, the zone `cms` to fallow.toml, the ban of Payload outside of it to tools/fallow-rules.jsonc, the source `cms` to specknit.toml, and the new variables to turbo.json and .env.example

## Phase 2: Foundational

**Purpose**: What every story needs: schemas, tables, the internal listener, the proof and the check of permissions.

- [X] T003 [P] Write the schemas of the contracts in packages/contracts/src/permissions.ts, packages/contracts/src/publications.ts, packages/contracts/src/admin-api.ts and packages/contracts/src/settings-document.ts, and export them in packages/contracts/src/index.ts
- [X] T004 [P] Create the tables `definition`, `part_switch`, `admin_command` and `admin_audit_entry` with the trigger as in [data-model.md](data-model.md#schema-platform) in packages/database/src/migrations/<next>-administration.ts, packages/database/src/migrate.ts and packages/database/src/generated/types.ts
- [X] T005 [P] Create the role `knit_cms` and the schema `cms` without rights in `platform` in compose.yaml and infrastructure/stacks/data.yaml
- [X] T006 [P] Build the configuration of Payload from arguments (database, storage, platform, clock), without GraphQL, in apps/cms/src/config.ts, apps/cms/src/payload.config.ts and apps/cms/src/settings.ts, with the server in apps/cms/src/server.ts and the routes of the panel in apps/cms/src/routes/ (depends on T003, T005)
- [X] T007 [P] Open the internal listener in apps/api/src/internal-server.ts, start it in apps/api/src/main.ts with its settings in apps/api/src/settings.ts, or extend it if 007 created it (depends on T003)
- [X] T008 Write the helpers that start the CMS, the API and a server that loses answers, and the stand-ins for kinds and operations, in tests/integration/src/cms-support.ts and tests/integration/src/platform-stand-ins.ts
- [X] T009 Test "A request without a valid proof or through the public address is refused" (`test:content-management/fr-014`), "The proof for an adjustment of 500 beads is sent with an amount of 5000" (`test:content-management/fr-014-changed`), an age of 61 seconds, another key and an unknown permission in tests/integration/src/admin-proof.test.ts, with the vectors that both sides share in tests/contract/src/admin-proof.test.ts (`req:content-management/fr-014#1`) (tag)
- [X] T010 Sign the proof and call the listener in apps/cms/src/platform/proof.ts and apps/cms/src/platform/client.ts, and check it before every route in apps/api/src/modules/administration/proof.ts and apps/api/src/modules/administration/routes.ts (`req:content-management/fr-014#1`) (tag)
- [X] T011 Write entries of the audit within an open transaction in apps/api/src/modules/administration/audit.ts and apps/cms/src/audit/collection.ts (`req:content-management/fr-020#1`)
- [X] T012 Create the collections of administrators and roles, the start roles, the first migration of the CMS and the function `requires`, used by every collection and endpoint, in apps/cms/src/administrators/administrators.ts, apps/cms/src/administrators/roles.ts, apps/cms/src/administrators/permissions.ts and apps/cms/src/migrations/ (`req:content-management/fr-004#1`) (tag)

**Checkpoint**: a signed request reaches the module and is checked. The stories can start.

## Phase 3: User Story 1 - Publish content safely (P1)

**Goal**: A draft becomes content in force, or the reasons are at the document. **Independent test**: publish a valid and a wrong version of `settings` and compare the state in the platform.

### Tests for User Story 1

- [X] T013 [P] [US1] Test "A saved draft gets the next version and players see no difference" (`test:content-management/fr-007`), "A save on top of an older version is refused" (`test:content-management/fr-008`) and restoring an earlier version in tests/integration/src/cms-drafts.test.ts (`req:content-management/fr-007#1`, `req:content-management/fr-008#1`) (tag)
- [X] T014 [P] [US1] Test "A lower version and an equal one with other content are refused" (`test:content-management/fr-010`), "The answer to version 4 is lost and version 4 is sent again" (`test:content-management/fr-010-repeated`), two versions at once, a refused version that is sent again, a withdrawal of a kind that has none, and a refused shipped definition that neither stops the start nor the others in tests/integration/src/definitions.test.ts (`req:content-management/fr-010#1`) (tag)
- [X] T015 [P] [US1] Test "A published version is accepted, a wrong one is refused with all reasons" (`test:content-management/fr-009`), "The answer to version 4 is lost and version 5 is published and refused" (`test:content-management/fr-009-lost`), a withdrawal, a silent platform, a crash after sending and "95 of 100 publications show their result within 5 seconds" (`test:content-management/sc-001`) in tests/integration/src/cms-publications.test.ts (`req:content-management/fr-009#1`, `req:content-management/sc-001#1`) (tag)
- [X] T016 [P] [US1] Test "Every kind can be edited, duplicated, published and taken over" (`test:content-management/fr-012`), "A shipped item is taken over and published with a new name only" (`test:content-management/fr-012-shipped`), "A document with an amount of the economy is refused" (`test:content-management/fr-013`) for each kind that exists, a notice without a contact address and a picture, a preview of each kind that has one and of one that has none, and that nothing shipped is overwritten, in tests/integration/src/cms-kinds.test.ts (`req:content-management/fr-012#1`, `req:content-management/fr-013#1`) (tag)
- [X] T017 [P] [US1] Test "A picture is stored, and a document needs its text alternative" (`test:content-management/fr-019`), "A text file is uploaded as banner.png" (`test:content-management/fr-019-content`), "The picture of a banner in force is deleted" (`test:content-management/fr-019-used`), "The picture of a withdrawn item is deleted" (`test:content-management/fr-019-withdrawn`), 5 MB and 4096 pixels with one more each, in tests/integration/src/cms-pictures.test.ts (`req:content-management/fr-019#1`) (tag)
- [X] T018 [P] [US1] Test "The document shows sending, then accepted or the reasons at their fields" (`test:content-management/fr-009-shown`), "Two administrators save on top of version 3" (`test:content-management/fr-008-input`) in tests/e2e/src/cms/publish.spec.ts, for the project `desktop` in tests/e2e/playwright.config.ts (`req:content-management/fr-008#1`, `req:content-management/fr-009#1`)

### Implementation for User Story 1

- [X] T019 [US1] Order versions, answer repetitions, call `applyDefinition`, refuse impossible withdrawals, apply shipped definitions at the start, pass previews to `createPreview` and list what is in force in apps/api/src/modules/administration/definitions.ts and apps/api/src/modules/administration/routes.ts (`req:content-management/fr-010#1`) (tag)
- [X] T020 [P] [US1] Refuse unknown fields and values outside of the closed lists, with all reasons, in apps/api/src/modules/administration/reasons.ts (`req:content-management/fr-013#1`) (tag)
- [X] T021 [P] [US1] Accept the document `settings` and offer `siteSettings` in apps/api/src/modules/administration/settings.ts (`req:content-management/fr-012#1`)
- [X] T022 [US1] Raise the version under the lock of the row in apps/cms/src/documents/version.ts (`req:content-management/fr-007#1`) (tag)
- [X] T023 [US1] Refuse a save on top of an older version, and keep the input in the form, in apps/cms/src/documents/conflict.tsx and apps/cms/src/documents/version.ts (`req:content-management/fr-008#1`) (tag)
- [X] T024 [US1] Create the collection of publications, `deliver` and the loop in apps/cms/src/publications/collection.ts, apps/cms/src/publications/publish.ts, apps/cms/src/publications/deliver.ts and apps/cms/src/server.ts (`req:content-management/fr-009#1`) (tag)
- [X] T025 [US1] Show the state and the reasons, and offer to publish, in apps/cms/src/publications/publish-button.tsx, apps/cms/src/publications/state.tsx and apps/cms/src/publications/field-reasons.tsx (`req:content-management/fr-009#1`)
- [X] T026 [P] [US1] Store checked pictures in RustFS and refuse to delete one that is used or belongs to a withdrawn item or achievement in apps/cms/src/pictures/collection.ts, apps/cms/src/pictures/inspect.ts and apps/cms/src/pictures/usage.ts (`req:content-management/fr-019#1`) (tag)
- [X] T027 [US1] Create a collection for each kind whose schema exists, with duplicating and taking over, in apps/cms/src/documents/kinds/, apps/cms/src/documents/collection.ts and apps/cms/src/documents/take-over.ts, and register them in apps/cms/src/config.ts (`req:content-management/fr-012#1`) (tag)

## Phase 4: User Story 2 - Give each administrator only the rights they need (P1)

**Goal**: Administrators are invited, limited and deactivated. **Independent test**: try every action with each start role.

### Tests for User Story 2

- [X] T028 [P] [US2] Test "The operator creates the first administrator once, and nobody can register" (`test:content-management/fr-001`), "A signed-in player opens the CMS with the cookie of the platform" (`test:content-management/fr-001-player`), "An administrator signs in and is signed out after 8 hours" (`test:content-management/fr-002`), "The password is wrong 5 times in a row and right the sixth time" (`test:content-management/fr-002-lock`), that a refresh does not extend the 8 hours, and that all refusals have one text in tests/integration/src/cms-sign-in.test.ts (`req:content-management/fr-001#1`, `req:content-management/fr-002#1`) (tag)
- [X] T029 [P] [US2] Test "An administrator is invited, sets a password with a link and cannot use it twice" (`test:content-management/fr-003`), "An administrator is deactivated and sends a request with the old sign-in" (`test:content-management/fr-003-deactivated`), "A changed role is in force at the next action, and nobody can give more than they have" (`test:content-management/fr-005`), "The last active owner cannot be deactivated or lose the role" (`test:content-management/fr-006`), "Two owners deactivate each other at the same time" (`test:content-management/fr-006-concurrent`) and a link after 24 hours in tests/integration/src/cms-administrators.test.ts (`req:content-management/fr-003#1`, `req:content-management/fr-005#1`, `req:content-management/fr-006#1`) (tag)
- [X] T030 [P] [US2] Test "An action without its permission is refused in the interface and as a direct request" (`test:content-management/fr-004`), "Each start role can do exactly what the table says" (`test:content-management/sc-003`) against the CMS and the listener, and that no collection or endpoint lacks a permission, in tests/integration/src/cms-permissions.test.ts (`req:content-management/fr-004#1`, `req:content-management/sc-003#1`) (tag)

### Implementation for User Story 2

- [X] T031 [P] [US2] Create the first administrator with a command and refuse every registration in apps/cms/src/administrators/first-administrator.ts and apps/cms/package.json (`req:content-management/fr-001#1`) (tag)
- [X] T032 [P] [US2] Limit the sign-in, refuse a refresh, and give one text for every refusal in apps/cms/src/administrators/sign-in.ts (`req:content-management/fr-002#1`) (tag)
- [X] T033 [US2] Invite with a link, deactivate and reactivate in apps/cms/src/administrators/invitation.ts and apps/cms/src/administrators/administrators.ts (`req:content-management/fr-003#1`) (tag)
- [X] T034 [US2] Limit who can give which permission in apps/cms/src/administrators/roles.ts (`req:content-management/fr-005#1`) (tag)
- [X] T035 [US2] Protect the role Owner and the last owner with a lock in apps/cms/src/administrators/owners.ts (`req:content-management/fr-006#1`) (tag)

## Phase 5: User Story 3 - Help a player (P1)

**Goal**: Support finds a player, reads and acts. **Independent test**: find a prepared player, adjust the balance twice with one key, and compare the ledger.

### Tests for User Story 3

- [X] T036 [P] [US3] Test "Block, adjustment and cancelling work once, with a reason" (`test:content-management/fr-015`), "The same adjustment arrives twice at the same time" (`test:content-management/fr-015-twice`), "The cancelling of a tournament is not possible for the moment and is repeated with the same key" (`test:content-management/fr-015-unavailable`), a reason with 9, 10, 500 and 501 characters, a refusal by the owner and another request with the same key in tests/integration/src/admin-commands.test.ts (`req:content-management/fr-015#1`) (tag)
- [X] T037 [P] [US3] Test "A player is found by each exact value, without the email address if the right is missing" (`test:content-management/fr-016`), "Transactions and sessions appear 50 at a time, and a player without any gets an empty list" (`test:content-management/fr-017`), "An exchange lies at the border of a page with 50 transactions" (`test:content-management/fr-017-border`), a deleted player, filters, equal instants at the border of a page, and each right without the other in tests/integration/src/admin-queries.test.ts (`req:content-management/fr-016#1`, `req:content-management/fr-017#1`) (tag)
- [X] T038 [P] [US3] Test "A command names its target and effect and is confirmed without a mouse" (`test:content-management/fr-015-confirm`), a result that is not known, and axe for the views in tests/e2e/src/cms/players.spec.ts (`req:content-management/fr-015#1`)

### Implementation for User Story 3

- [X] T039 [US3] Define `AdminOperations`, record keys and answers, and carry out commands in apps/api/src/modules/administration/operations.ts and apps/api/src/modules/administration/commands.ts, with the functions of the owners in apps/api/src/main.ts (`req:content-management/fr-015#1`) (tag)
- [X] T040 [US3] Find a player and leave out what the permissions do not allow in apps/api/src/modules/administration/players.ts (`req:content-management/fr-016#1`) (tag)
- [X] T041 [US3] Answer with pages of transactions and sessions in apps/api/src/modules/administration/query-routes.ts (`req:content-management/fr-017#1`) (tag)
- [X] T042 [US3] Add the commands and queries in apps/api/src/modules/administration/command-routes.ts and apps/api/src/modules/administration/query-routes.ts, and to apps/api/src/modules/administration/routes.ts (`req:content-management/fr-015#1`, `req:content-management/fr-016#1`, `req:content-management/fr-017#1`)
- [X] T043 [US3] Build the view of players with search, histories and the dialog for commands in apps/cms/src/views/players.tsx, apps/cms/src/views/command-dialog.tsx and apps/cms/src/platform/endpoints.ts (`req:content-management/fr-015#1`, `req:content-management/fr-016#1`, `req:content-management/fr-017#1`)
- [X] T044 [US3] Build the cancelling of a tournament in apps/cms/src/views/tournaments.tsx (`req:content-management/fr-015#1`)

## Phase 6: User Story 4 - Schedule a publication (P2)

**Goal**: Content goes live and ends without a person. Needs the publications of user story 1. **Independent test**: schedule, move the clock, look at what is in force.

### Tests for User Story 4

- [X] T045 [P] [US4] Test "A scheduled publication and a withdrawal are in force within 60 seconds, a cancelled one never" (`test:content-management/fr-011`), "Version 5 is accepted before the scheduled version 4 is due" (`test:content-management/fr-011-outdated`), "A publication is scheduled for 18:00 and the CMS is off until 18:10" (`test:content-management/fr-011-late`), "The administrator of a schedule is deactivated before it is due" (`test:content-management/fr-011-rights`), "A scheduled publication was accepted and every answer is lost for 24 hours" (`test:content-management/fr-011-unknown`), a time in the past, and 24 hours without an answer in tests/integration/src/cms-schedule.test.ts (`req:content-management/fr-011#1`) (tag)

### Implementation for User Story 4

- [X] T046 [US4] Schedule, cancel, check rights and versions when due, and check a failed publication against what is in force in apps/cms/src/publications/schedule.ts and apps/cms/src/publications/deliver.ts (depends on T024) (`req:content-management/fr-011#1`) (tag)
- [X] T047 [US4] Enter and show times in UTC in apps/cms/src/publications/schedule-form.tsx (`req:content-management/fr-011#1`)

## Phase 7: User Story 5 - Stop a part of the arcade (P2)

**Goal**: A part is off within 5 seconds. **Independent test**: switch each part off and try its action.

### Tests for User Story 5

- [X] T048 [P] [US5] Test "Each part that is off refuses new actions within 5 seconds" (`test:content-management/fr-018`), "Paid sessions are switched off while one is running" (`test:content-management/fr-018-running`), a restart of the API, and the refused action of each part that exists in tests/integration/src/switches.test.ts (`req:content-management/fr-018#1`) (tag)

### Implementation for User Story 5

- [X] T049 [US5] Write `requirePartOpen` and the change of a part in apps/api/src/modules/administration/switches.ts, with its routes in apps/api/src/modules/administration/routes.ts (`req:content-management/fr-018#1`) (tag)
- [X] T050 [US5] Build the view of the switches in apps/cms/src/views/switches.tsx (`req:content-management/fr-018#1`)

## Phase 8: User Story 6 - Find out who did what (P2)

**Goal**: Every action names a person. **Independent test**: carry out one action of each kind and find all of them.

### Tests for User Story 6

- [X] T051 [P] [US6] Test "Each kind of action is in the audit and can be filtered" (`test:content-management/fr-020`), "The transaction of an adjustment fails after the ledger was written" (`test:content-management/fr-020-together`), "Version 3 arrives after version 4 was accepted and is refused" (`test:content-management/fr-020-outdated`), that no entry has an email address of a player, a link or a proof, and that the database refuses changes and early deletions in tests/integration/src/admin-audit.test.ts (`req:content-management/fr-020#1`) (tag)
- [X] T052 [P] [US6] Test "An account with a block and an adjustment is deleted" (`test:content-management/fr-021`), "The deletion of an account fails after the reasons were erased" (`test:content-management/fr-021-failed`), an adjustment at the same time, and that the entries of the CMS have no reason about a player in tests/integration/src/admin-audit-deletion.test.ts (`req:content-management/fr-021#1`) (tag)

### Implementation for User Story 6

- [X] T053 [US6] Answer filtered pages of the audit, and remove entries after 730 days and keys after 30 days, in apps/api/src/modules/administration/audit.ts, apps/api/src/modules/administration/retention.ts and apps/api/src/modules/administration/routes.ts (`req:content-management/fr-020#1`) (tag)
- [X] T054 [US6] Erase the reasons in the entries of a deleted account as `AccountParticipant` in apps/api/src/modules/administration/account-participant.ts, and pass it to 003 in apps/api/src/main.ts (`req:content-management/fr-021#1`) (tag)
- [X] T055 [US6] Build the page with one tab for each audit, and remove old entries of the CMS, in apps/cms/src/views/audit.tsx and apps/cms/src/audit/retention.ts (`req:content-management/fr-020#1`)

## Phase 9: Polish

**Purpose**: Production, failure of the CMS, documentation.

- [x] T056 Test the role of the database, the networks, the limit of 640 MB, the missing public route of the listener, the restored schema `cms`, and that a release leaves the CMS out while its Payload is a beta without acceptance in tests/infrastructure/src/cms.test.ts, bootstrap.test.ts, restore.test.ts and tests/tooling/src/payload-version.test.ts
- [x] T057 Define the stacks in infrastructure/stacks/cms.yaml and infrastructure/stacks/cms-migrations.yaml, the network `knit-arcade-internal` in infrastructure/stacks/api.yaml, the credential for `public/cms/` in infrastructure/stacks/storage.yaml, and the application, its name, its keys and its project for errors in infrastructure/operations/src/inventory.ts, infrastructure/docker/application.Dockerfile and .github/workflows/release.yml
- [ ] T058 Test "The arcade works while the CMS is stopped" (`test:content-management/sc-002`) in tests/e2e/src/cms-outage.spec.ts with a CMS of its own that is stopped after a publication (`req:content-management/sc-002#1`) (tag)
- [x] T059 Describe the CMS for administrators and operators, with the rotation of keys and the takeover of definitions, in docs/infrastructure/architecture.md, docs/architecture/overview.md, specs/002-production-infrastructure/contracts/domains.md and .specify/memory/stack.md
- [ ] T060 Go through specs/023-content-management/quickstart.md
- [ ] T061 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace`, and expect all three to pass

## Dependencies and Order

- Phase 1 before phase 2 before all stories. Phase 9 comes last.
- User stories 1, 2, 3, 5 and 6 only need phase 2. User story 4 needs the publications of user story 1.
- Several stories change `routes.ts` of the module and `payload.config.ts`. These tasks run one after the other.
- A kind of another feature is added in the task for the collections when its schema exists. Later ones are added by the feature that owns the kind.

## Parallel Work

- In phase 2, T003, T004 and T005 have no common file.
- All tests of one story can be written at the same time.
- After phase 2, one person can work on the publications (user story 1), one on administrators (user story 2) and one on players (user story 3).

## Smallest Useful Delivery

Phases 1 to 4: one kind, the settings, can be published safely, by administrators with limited rights. User stories 3 to 6 follow in any order, and production comes with phase 9.

## Tags that are still to be set

The mechanism of these requirements exists, and so do their tests, with stand-ins for what belongs to other features. They stay in the list of [spec.md](spec.md) and have no
tags until the last part of them is connected in apps/api/src/main.ts. The pull request that connects it sets the tags and removes the requirement from the list.

| Requirement | Missing |
|---|---|
| FR-012 | The kinds of 011 to 013, 021 and 026, each added by its feature. Items, banners, promo tiles, pages and reward calendars have their forms |
| FR-015 | `cancelTournament` of 021 |
| FR-016 | `levelOf` of 011 |
| FR-017 | `sessionsForAdmin` of 007 |
| FR-018 | The use of `requirePartOpen` by paid sessions (007) and tournament entries (021). The registration, the shop and the exchange use it |
| SC-002 | An arcade with paid sessions (007), and T058 |

| Tag | Place |
|---|---|
| `impl:content-management/fr-012` | `createTakeOverEndpoint` in apps/cms/src/documents/take-over.ts |
| `test:content-management/fr-012` | "of $slug can be taken over, edited and published" in tests/integration/src/cms-kinds.test.ts |
| `test:content-management/fr-012-shipped` | "keep the picture of a shipped document until another one is chosen" in tests/integration/src/cms-kinds.test.ts |
| `impl:content-management/fr-015` | `addCommandRoutes` in apps/api/src/modules/administration/command-routes.ts |
| `test:content-management/fr-015` | "work once, with a reason" in tests/integration/src/admin-commands.test.ts |
| `test:content-management/fr-015-twice` | "have one effect if the same command arrives twice at the same time" in tests/integration/src/admin-commands.test.ts |
| `test:content-management/fr-015-unavailable` | "leave no trace if they are not possible for the moment, …" in tests/integration/src/admin-commands.test.ts |
| `test:content-management/fr-015-confirm` | "A command names its target and effect and is confirmed without a mouse" in tests/e2e/src/cms/players.spec.ts |
| `impl:content-management/fr-016` | `findPlayer` in apps/api/src/modules/administration/players.ts |
| `test:content-management/fr-016` | "is found by each exact value, …" in tests/integration/src/admin-queries.test.ts |
| `impl:content-management/fr-017` | `addHistoryRoutes` in apps/api/src/modules/administration/query-routes.ts |
| `test:content-management/fr-017` | "appear 50 at a time, and a player without any gets an empty list" in tests/integration/src/admin-queries.test.ts |
| `test:content-management/fr-017-border` | "have both movements of an exchange at the border of a page" in tests/integration/src/admin-queries.test.ts |
| `impl:content-management/fr-018` | `requirePartOpen` in apps/api/src/modules/administration/switches.ts |
| `test:content-management/fr-018` | "%s refuses new actions as soon as it is off, without a charge" in tests/integration/src/switches.test.ts |
| `test:content-management/fr-018-running` | "lets a paid session that began before end with its payout" in tests/integration/src/switches.test.ts |

The page for tournaments asks for the identifier. 021 can show the name, as soon as its definitions are there.

# Tasks: Command Line for the CMS

**Input**: Design documents from `/specs/029-cms-cli/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task.

## Phase 1: Setup

- [X] T001 Try one executable file, and write the results to specs/029-cms-cli/research.md
- [X] T002 Create apps/cms-cli, and the schemas of the interface in packages/contracts/src/cms-api.ts

## Phase 2: User Story 1 - Give an agent access (P1)

- [X] T003 [US1] Create the collection, the migration and the endpoints in apps/cms/src/access-tokens, and test them in tests/integration/src/cms-tokens.test.ts (`req:cms-cli/fr-001#1`, `req:cms-cli/fr-003#1`) (tag)
- [X] T004 [US1] Add the strategy with its closed list of addresses, and intersect the rights in apps/cms/src/administrators/permissions.ts (`req:cms-cli/fr-002#1`, `req:cms-cli/fr-004#1`) (tag)
- [X] T005 [US1] Name the token in the audit (`req:cms-cli/fr-005#1`) (tag)
- [X] T006 [P] [US1] Create the page for tokens in apps/cms/src/access-tokens, and test it in tests/e2e-cms (`req:cms-cli/fr-001#1`) (tag)

## Phase 3: User Story 2 - Publish content from a terminal (P1)

- [X] T007 [P] [US2] Read and save drafts as documents in apps/cms/src/documents/draft-endpoints.ts, and test them in tests/integration/src/cms-documents.test.ts (`req:cms-cli/fr-006#1`) (tag)
- [X] T008 [P] [US2] Describe the kinds in apps/cms/src/documents/describe-kinds.ts (`req:cms-cli/fr-007#1`) (tag)
- [X] T009 [P] [US2] Build client, sign-in and output of the tool in apps/cms-cli (`req:cms-cli/fr-008#1`, `req:cms-cli/fr-015#1`) (tag)
- [X] T010 [US2] Add the commands for documents and publications (`req:cms-cli/fr-009#1`, `req:cms-cli/fr-010#1`) (tag)
- [X] T011 [US2] Add the commands for pictures (`req:cms-cli/fr-011#1`, `req:cms-cli/fr-012#1`, `req:cms-cli/fr-013#1`, `req:cms-cli/fr-014#1`) (tag)
- [X] T012 [US2] Run the tool against the real CMS in tests/integration/src/cms-cli.test.ts (`req:cms-cli/sc-001#1`) (tag)

## Phase 4: User Story 3 - Install one file (P2)

- [X] T013 [P] [US3] Build the executable, and test it without Node.js (`req:cms-cli/fr-016#1`) (tag)
- [X] T014 [US3] Build, start and attach the files in .github/workflows/release.yml (`req:cms-cli/fr-017#1`) (tag)

## Phase 5: Polish

- [ ] T015 Write docs/cms-cli.md, and update README.md, docs/architecture/overview.md and docs/infrastructure
- [ ] T016 Write scenarios.md and edges.md, and let somebody else review code and tests

## Dependencies

T004 and T005 need T003. T010 and T011 need T009. T012 needs everything before it. T014 needs T013.

# Tasks: Wallet

**Input**: Design documents from `/specs/008-wallet/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. A test is written before the code that it checks, and fails first.

## Prerequisites

The owner accepts ADR-0032, ADR-0033, ADR-0034, ADR-0036 and ADR-0037 before the first task.

| Feature | What is needed | Kind | Earlier start with |
|---|---|---|---|
| Player identity (003) | The table of accounts, `requireActiveAccount`, the interface `AccountParticipant`, the sign-in of a request | Run time | The migration of the accounts and the interface alone. Stories 1 and 2 need nothing else |
| Game sessions (007) | `hasOpenSessions` | Run time, only for the refill | A function that is passed in and answers no. Stories 1, 2 and 4 to 7 do not need it |
| Catalog, tournaments, shop (005, 021, 015) | Names for the history | Run time, optional | Without them an entry shows its kind alone |
| Content management (023) | Proof, permissions and paths of the administrative API | Run time, only for story 5 | Calls of the two functions with an actor made by the test |
| App shell (025) | Frame of the page, states of sections, catalogs of texts | Run time, only for pages | None. The pages wait for it |

Every other feature that moves value needs phases 1 and 2 of this one.

## Phase 1: Setup

- [x] T001 Add `fast-check` to pnpm-workspace.yaml, apps/api/package.json and tests/integration/package.json, add the entry `./wallet` to apps/api/package.json, and update pnpm-lock.yaml
- [x] T002 Write the schemas of the HTTP contract in packages/contracts/src/wallet.ts, and export them together with the optional `details` of the error envelope from packages/contracts/src/index.ts

## Phase 2: Foundational

**Purpose**: The ledger. All stories and all other features with value build on it.

- [x] T003 [P] Test the rules of transactions, with examples and properties, in apps/api/src/modules/wallet/kinds.test.ts: "A kind with the wrong currency, direction or side, or with two players, is refused" as test:wallet/fr-005 (`req:wallet/fr-005#1`) (tag)
- [x] T004 [P] Test the ledger on PostgreSQL in tests/integration/src/wallet/ledger.test.ts, each check of the database also with statements that go past the module: "A wallet has one balance of beads and one of stitches" as test:wallet/fr-001; "Changing or removing a recorded transaction is refused" as test:wallet/fr-002; "A transaction whose amounts do not add up to 0 is refused" as test:wallet/fr-003; "An operation is worth 0 beads" as test:wallet/fr-003-zero; "A debit of exactly the balance leaves 0" as test:wallet/fr-004; "An escrow with 100 beads should pay 101" as test:wallet/fr-004-escrow; "The operation of the caller fails, and its transaction is gone as well" as test:wallet/fr-006; "A repeated key returns the first result" as test:wallet/fr-007; "The key of a stake of 20 beads arrives again with 50 beads" as test:wallet/fr-007-conflict (`req:wallet/fr-001#1`, `req:wallet/fr-002#1`, `req:wallet/fr-003#1`, `req:wallet/fr-004#1`, `req:wallet/fr-006#1`, `req:wallet/fr-007#1`) (tag)
- [x] T005 Create the tables of data-model.md with their checks, keys, indexes, triggers and rights in packages/database/src/migrations/0006-create-ledger.ts, list it in packages/database/src/migrate.ts, and generate packages/database/src/generated/types.ts (`req:wallet/fr-002#1`) (tag)
- [x] T006 Write the list of kinds and the check of a transaction as pure functions in apps/api/src/modules/wallet/kinds.ts, and the errors of the ledger contract in apps/api/src/modules/wallet/errors.ts (`req:wallet/fr-003#1`, `req:wallet/fr-005#1`) (tag)
- [x] T007 Lock wallets in ascending order and read balances in apps/api/src/modules/wallet/wallets.ts (`req:wallet/fr-001#1`) (tag)
- [x] T008 Implement `post` as plan.md describes it in apps/api/src/modules/wallet/post.ts (`req:wallet/fr-004#1`, `req:wallet/fr-006#1`, `req:wallet/fr-007#1`) (tag)
- [x] T009 Export the functions of the ledger contract from apps/api/src/modules/wallet/index.ts, and pass the clock to the module in apps/api/src/main.ts

**Checkpoint**: Other features can start to post.

## Phase 3: User Story 1 - Start with beads (P1)

**Goal**: A new account has 1000 beads. **Independent test**: create an account through the participant and compare balances and history.

- [x] T010 [P] [US1] Test starting balance and bonus in tests/integration/src/wallet/start.test.ts: "A new account has 1000 beads and 0 stitches, and a failed registration leaves nothing" as test:wallet/fr-008; "The first confirmed address gives 500 beads, another one later nothing" as test:wallet/fr-009; "The address is confirmed twice at the same time" as test:wallet/fr-009-concurrent (`req:wallet/fr-008#1`, `req:wallet/fr-009#1`) (tag)
- [x] T011 [P] [US1] Create the wallet with its starting balance as a participant in apps/api/src/modules/wallet/participant.ts (depends on T010) (`req:wallet/fr-008#1`) (tag)
- [x] T012 [P] [US1] Grant the bonus for a confirmed address in apps/api/src/modules/wallet/email-bonus.ts (depends on T010) (`req:wallet/fr-009#1`) (tag)
- [x] T013 [US1] Export both from apps/api/src/modules/wallet/index.ts, and pass the participant to player identity in apps/api/src/main.ts (`req:wallet/fr-008#1`, `req:wallet/fr-009#1`)

**Checkpoint**: Players have beads.

## Phase 4: User Story 2 - Rely on the balance (P1)

**Goal**: Repetition, simultaneous requests and failures change nothing about the books. **Independent test**: random operations against a model.

- [x] T014 [P] [US2] Test simultaneous operations behind a held lock in tests/integration/src/wallet/concurrency.test.ts: "Two debits of 50 beads at the same time with a balance of 50" as test:wallet/fr-004-concurrent; "The key of a stake arrives twice at the same time" as test:wallet/fr-007-concurrent; "100 debits at the same time spend 100 beads once" as test:wallet/sc-002 (`req:wallet/fr-004#1`, `req:wallet/fr-007#1`), (`req:wallet/sc-002#1`) (tag)
- [x] T015 [P] [US2] Test a process that ends itself before the commit in tests/integration/src/wallet/crash.test.ts, with the child process in tests/integration/src/wallet/crash-process.ts: "The process stops after the debit and before the commit" as test:wallet/fr-006-crash (`req:wallet/fr-006#1`)
- [x] T016 [P] [US2] Test generated operations against a simple model in tests/integration/src/wallet/properties.test.ts: "10 000 random operations leave balanced books" as test:wallet/sc-001 (`req:wallet/sc-001#1`) (tag)
- [x] T017 [US2] Map the errors of the ledger to answers of the HTTP API, log refused operations and raise alarms for defects of a caller in apps/api/src/modules/wallet/errors.ts (`req:wallet/fr-004#1`, `req:wallet/fr-007#1`)

**Checkpoint**: The ledger is safe to build on.

## Phase 5: User Story 3 - Get back into the game (P1)

**Goal**: A player without beads gets 100 once a day, and sees why or why not. **Independent test**: 9 beads, two requests, next day.

- [x] T018 [P] [US3] Test the refill with a set clock in tests/integration/src/wallet/refill.test.ts: "Refill with 9, with 10 and with 0 beads" as test:wallet/fr-010; "With 10 beads, a refill and a stake of 10 at the same time" as test:wallet/fr-010-race; "A second refill on the same day is refused with the next instant" as test:wallet/fr-011; "Refill at 23:59:59.999 and at 00:00:00.000 UTC" as test:wallet/fr-011-midnight; "Two refills at the same time with different keys" as test:wallet/fr-011-concurrent (`req:wallet/fr-010#1`, `req:wallet/fr-011#1`) (tag)
- [x] T019 [P] [US3] Test the independence of Valkey in tests/integration/src/wallet/ephemeral-store.test.ts: "The ephemeral store is emptied" as test:wallet/sc-003 (`req:wallet/sc-003#1`) (tag)
- [x] T020 [P] [US3] Test the page in tests/e2e/src/wallet.spec.ts, with axe, the keyboard and 320 pixels: "A player sees balances, the state of the refill and that nothing has a money value, and a guest is asked to sign in" as test:wallet/fr-012; "The wallet cannot be read" as test:wallet/fr-012-unavailable; "The whole page works without a mouse, and the result of a refill is announced", "The whole page fits a width of 320 pixels" as test:wallet/fr-020 (`req:wallet/fr-012#1`, `req:wallet/fr-020#1`) (tag)
- [x] T021 [P] [US3] Implement the state of the refill and the refill in apps/api/src/modules/wallet/refill.ts (depends on T018) (`req:wallet/fr-010#1`, `req:wallet/fr-011#1`) (tag)
- [x] T022 [US3] Answer `GET /v1/wallet` and `POST /v1/wallet/refill` in apps/api/src/modules/wallet/routes.ts, mount them in apps/api/src/app.ts, and pass `hasOpenSessions` in apps/api/src/main.ts (`req:wallet/fr-010#1`, `req:wallet/fr-011#1`, `req:wallet/fr-012#1`)
- [x] T023 [US3] Render the page with its sections, the balances and the note about money in apps/web/src/routes/wallet.tsx, apps/web/src/features/wallet/wallet-page.tsx, apps/web/src/features/wallet/wallet-query.ts, apps/web/src/features/wallet/balances.tsx and apps/web/src/texts/wallet.ts (`req:wallet/fr-012#1`) (tag)
- [x] T024 [US3] Write the refill with its reasons and its announced result in apps/web/src/features/wallet/refill.tsx (`req:wallet/fr-020#1`) (tag)

**Checkpoint**: The first useful delivery is complete.

## Phase 6: User Story 4 - Understand the balance (P2)

**Goal**: Every change can be looked up. **Independent test**: 45 transactions of all kinds.

- [ ] T025 [P] [US4] Test the history in tests/integration/src/wallet/history.test.ts: "45 transactions are read in pages of 20, for both currencies or one, and never those of another player" as test:wallet/fr-013; "A filter without any entry" as test:wallet/fr-013-empty; "A new transaction appears between the first and the second page" as test:wallet/fr-013-paging; "Names follow the language of the page, and are English without a translation or for an unknown language" as test:wallet/fr-014-language (`req:wallet/fr-014#1`), (`req:wallet/fr-013#1`) (tag)
- [ ] T026 [P] [US4] Test the entries of the page, with keyboard and 320 pixels, in tests/e2e/src/wallet-history.spec.ts: "An entry names kind, amount, balance, time and game, and a correction names no administrator" as test:wallet/fr-014 (`req:wallet/fr-014#1`) (tag)
- [x] T027 [P] [US4] Read the history by the number of the transaction, with names from `SubjectNames` in the language of the request, in apps/api/src/modules/wallet/history.ts (depends on T025) (`req:wallet/fr-013#1`) (tag)
- [ ] T028 [US4] Answer `GET /v1/wallet/transactions` in apps/api/src/modules/wallet/routes.ts, and pass the names of games, tournaments and items in apps/api/src/main.ts (depends on T022) (`req:wallet/fr-013#1`, `req:wallet/fr-014#1`)
- [ ] T029 [US4] Show the history with filter, more entries and words for every kind in apps/web/src/features/wallet/history.tsx, apps/web/src/features/wallet/wallet-query.ts and apps/web/src/texts/wallet.ts (depends on T023) (`req:wallet/fr-014#1`) (tag)

## Phase 7: User Story 5 - Correct a mistake (P2)

**Goal**: Corrections with a person and a reason. **Independent test**: correct up and down, and read as player and as administrator.

- [ ] T030 [P] [US5] Test corrections and the view of administrators in tests/integration/src/wallet/administration.test.ts: "A correction needs the right, a reason of 10 to 500 characters and an amount up to 10 000" as test:wallet/fr-015; "A correction of −301 beads with a balance of 300" as test:wallet/fr-015-refused; "An administrator reads the transactions of an active, a blocked and a deleted account" as test:wallet/fr-016; "An exchange is the last of 50 transactions on a page of an administrator" as test:wallet/fr-016-paging (`req:wallet/fr-015#1`, `req:wallet/fr-016#1`) (tag)
- [ ] T031 [P] [US5] Implement `adjustBalance` and `transactionsForAdmin` in apps/api/src/modules/wallet/administration.ts (depends on T030) (`req:wallet/fr-015#1`, `req:wallet/fr-016#1`) (tag)
- [ ] T032 [US5] Export both from apps/api/src/modules/wallet/index.ts, and pass them to the administrative API in apps/api/src/main.ts (`req:wallet/fr-015#1`, `req:wallet/fr-016#1`)

## Phase 8: User Story 6 - Notice a wrong balance (P2)

**Goal**: A difference raises an alarm within a day. **Independent test**: falsify one balance past the module.

- [x] T033 [P] [US6] Test the check in tests/integration/src/wallet/check.test.ts: "The check finds a balance that is wrong by 1, raises an alarm and changes nothing, also while transactions arrive" as test:wallet/fr-018 (`req:wallet/fr-018#1`) (tag)
- [x] T034 [P] [US6] Compare the books in one snapshot, store the report and remove old reports in apps/api/src/modules/wallet/check.ts (depends on T033) (`req:wallet/fr-018#1`) (tag)
- [x] T035 [US6] Run the check at 03:00 UTC and after a start without one, raise the alarms, and stop it with the process in apps/api/src/main.ts (`req:wallet/fr-018#1`)

## Phase 9: User Story 7 - Take or leave the data (P2)

**Goal**: Export and deletion are complete. **Independent test**: export, delete, and look for what is left.

- [x] T036 [P] [US7] Test export and deletion in tests/integration/src/wallet/closing.test.ts: "A deleted account has two balances of 0, one closing transaction and no reasons" as test:wallet/fr-017; "A payout arrives for a deleted account" as test:wallet/fr-017-closed; "The export has both balances and all transactions" as test:wallet/fr-019 (`req:wallet/fr-017#1`, `req:wallet/fr-019#1`) (tag)
- [x] T037 [P] [US7] Close and export the wallet as a participant in apps/api/src/modules/wallet/participant.ts (depends on T011, T036) (`req:wallet/fr-017#1`, `req:wallet/fr-019#1`) (tag)

## Phase 10: Polish

- [x] T038 [P] Describe the ledger as built in docs/architecture/data.md, and the module in docs/architecture/overview.md
- [x] T039 [P] Describe the alarm of the daily check and what a person does then in docs/infrastructure/recovery.md
- [ ] T040 Follow quickstart.md, and correct it where it is wrong
- [ ] T041 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace`, and expect all three to pass

## What Is Still Open

The code and the tests of these requirements exist, but a part of each belongs to a feature that is not built. They are in the list of [spec.md](spec.md) and have no tag yet.

| Requirement | Missing | Tags to set then |
|---|---|---|
| FR-014 | The names of games (`gameTitles` of 005), tournaments (021) and items (015), passed as `names` in apps/api/src/main.ts, and a name in the test in the browser | `impl:wallet/fr-014` above `Entry` in apps/web/src/features/wallet/history.tsx, `test:wallet/fr-014` above the first test of tests/e2e/src/wallet-history.spec.ts, `test:wallet/fr-014-language` above "The name of what a transaction is about" in tests/integration/src/wallet/history.test.ts |
| FR-015 | The path of 023 that checks `wallets.adjust` and writes the audit, and a test that a proof without the right is refused | `impl:wallet/fr-015` above `createAdjustBalance` in apps/api/src/modules/wallet/administration.ts, `test:wallet/fr-015` above "A correction" and `test:wallet/fr-015-refused` above its last case in tests/integration/src/wallet/administration.test.ts |
| FR-016 | The path of 023 that checks `wallets.read`, and its test | `impl:wallet/fr-016` above `transactionsForAdmin`, `test:wallet/fr-016` above "The transactions for an administrator" and `test:wallet/fr-016-paging` above its last case |

T013 is complete with the merge of 003. `hasOpenSessions` in apps/api/src/modules/game-sessions/queries.ts answers for one player from the table of 007. T029 of 007 extends it.

## Dependencies and Order

- Phase 2 blocks everything. Phases 3 to 9 each need phase 2 only, with these exceptions: phase 6 uses the page of T023, and phase 9 extends the participant of T011.
- The stories share `index.ts`, `routes.ts` and `main.ts`. Whoever works on several at once joins these files one after the other.

**Parallel work**: T003 and T004. T011 and T012. T014 to T016. T018 to T020. After phase 2, story 5 and story 6 beside story 3.

**Smallest useful delivery**: phases 1 to 5. For other features, phases 1 and 2 are enough to start.

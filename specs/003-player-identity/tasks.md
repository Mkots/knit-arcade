# Tasks: Player Identity

**Input**: Design documents from `/specs/003-player-identity/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. Inside each story the tests come first and have to fail before the code exists.

**(tag)** marks the task whose code or test carries the tag of the requirements in its line.

## Prerequisites

| From | What is needed | Kind | Earlier start |
|---|---|---|---|
| The owner | Acceptance of ADR-0031, 0033, 0035 and 0037, and later a mail provider with its records in DNS | Decision | None for the code. Mailpit replaces the provider until production |
| 007-game-sessions | The table of the outbox and `publish(tx, event)`. The participant that answers `open_game_session` | Run time | `publish` is an argument, and the tests pass one that records events. A participant of the test refuses the deletion |
| 008-wallet | `grantEmailBonus(tx, accountId)`, and the participant that creates, closes and exports a wallet | Run time | A minimal ledger table in the tests behind the same function and participant. The real one is needed for the last phase and before a release |
| 023-content-management | `requirePartOpen` and the administrative routes that call `blockAccount`. The participant that erases reasons | Run time | A function that always says "open". Its own release waits for the amendment of the constitution, this feature does not |
| 025-app-shell | Layout, form fields, dialogs, notices, catalogs of texts, the mascot | Development and run time | Plain pages with `packages/ui` as it is, replaced when the shell exists |

The other features need from here: tables and functions of the foundational phase, and `AccountParticipant`. Lobby-content reads the marker of the change of player from story 2.

## Phase 1: Setup

- [x] T001 Add `nodemailer` to pnpm-workspace.yaml and apps/api/package.json, and check its types with TypeScript 7
- [x] T002 [P] Add Mailpit with a pinned version to compose.yaml, and its container to tests/services/src/index.ts
- [x] T003 [P] Write the schemas of [http-api.md](contracts/http-api.md) in packages/contracts/src/identity.ts, and export them in packages/contracts/src/index.ts

## Phase 2: Foundational

**Purpose**: tables, settings, the way of a request, and the functions that other features use. Every story needs it. The browser test of the sessions is in story 2,
because it needs the form.

- [x] T004 Create the tables of [data-model.md](data-model.md) in packages/database/src/migrations/<next>-create-identity.ts, list the migration in packages/database/src/migrate.ts, and generate packages/database/src/generated/types.ts
- [x] T005 Add `GATEWAY_KEY`, `API_INTERNAL_URL`, `SMTP_URL` and `MAIL_FROM` to apps/api/src/config.ts, apps/web/src/config.server.ts, .env.example and turbo.json, with tests in apps/api/src/config.test.ts and apps/web/src/config.server.test.ts
- [x] T006 [P] Write the start of the API inside of a test, with clock, random values, participants and network address of the test, in tests/integration/src/identity/start-identity.ts (depends on T005)
- [x] T007 [P] Test "Requests reach the platform with the identity of the player, and internal interfaces do not answer" as `test:player-identity/fr-008`; "A sign-out carries the origin http://knit-arcade.win instead of https" as `test:player-identity/fr-008-origin` in apps/web/src/features/gateway/forward.server.test.ts (`req:player-identity/fr-008#1`) (tag)
- [x] T008 [P] Test "A request to the Platform API without the gateway finds nothing" as `test:player-identity/fr-008-gateway` in tests/integration/src/identity/gateway-key.test.ts (depends on T006) (`req:player-identity/fr-008#1`)
- [x] T009 [P] Implement [gateway.md](contracts/gateway.md) in apps/web/src/features/gateway/forward.server.ts, apps/web/src/features/gateway/session-cookie.server.ts and apps/web/src/routes/api/$.ts (depends on T007, T005) (`req:player-identity/fr-008#1`) (tag)
- [x] T010 [P] Refuse `/v1` without the key in apps/api/src/gateway-key.ts (depends on T008) (`req:player-identity/fr-008#1`)
- [x] T011 [P] Define `AccountParticipant` in apps/api/src/modules/identity/participants.ts, and implement `requireActiveAccount`, `lockAccount` and `publicAccounts` in apps/api/src/modules/identity/accounts.ts (depends on T004)
- [x] T012 [P] Hash and check passwords, at most 2 at once, in apps/api/src/modules/identity/password-hash.ts, with apps/api/src/modules/identity/password-hash.test.ts
- [x] T013 [P] Create, read, renew and end sessions in apps/api/src/modules/identity/sign-in-sessions.ts, and give each request its identity in apps/api/src/modules/identity/authenticate.ts (depends on T004) (`req:player-identity/fr-007#1`) (tag)
- [x] T014 [P] Test "Each limit refuses the next attempt and names the time to wait" as `test:player-identity/fr-020`; "The store of the counters stops between two wrong passwords" as `test:player-identity/fr-020-store` in tests/integration/src/identity/limits.test.ts (depends on T006) (`req:player-identity/fr-020#1`) (tag).
- [x] T015 [P] Count attempts in Valkey, and in the process without it, in apps/api/src/modules/identity/limits.ts with the table of FR-020 (depends on T014) (`req:player-identity/fr-020#1`) (tag)
- [x] T016 Assemble the module in apps/api/src/modules/identity/index.ts and apps/api/src/modules/identity/routes.ts, and start and stop it in apps/api/src/app.ts and apps/api/src/main.ts

**Checkpoint**: a request reaches the API with an identity, and other features can write their participants.

## Phase 3: User Story 1 - Create an account (P1)

**Goal**: two inputs make a guest a player.

**Independent test**: register, and read account, nickname and balance.

- [x] T017 [P] [US1] Test every rule of FR-004 with 9, 10, 128 and 129 characters, and with letters outside of ASCII, in apps/api/src/modules/identity/password-rules.test.ts (`req:player-identity/fr-004#1`)
- [x] T018 [P] [US1] Test "A nickname has two words and four digits, and at most 24 characters" as `test:player-identity/fr-005` in apps/api/src/modules/identity/nickname.test.ts (`req:player-identity/fr-005#1`) (tag)
- [x] T019 [P] [US1] Test "The registration is switched off" as `test:player-identity/fr-001-closed`; "The tenth registration of a network address is repeated because its answer was lost" as `test:player-identity/fr-020-repeat`; "A password is refused for each broken rule, and never stored or logged in readable form" as `test:player-identity/fr-004`; "Account, nickname, wallet and starting balance exist together" as `test:player-identity/fr-002`; "The answer of a registration is lost and the browser repeats it with the same key and inputs" as `test:player-identity/fr-002-replay`; "The starting balance cannot be written during a registration" as `test:player-identity/fr-002-rollback`; "An address with 254 characters, then one with 255" as `test:player-identity/fr-003`; "All 10 generated nicknames are taken" as `test:player-identity/fr-005-exhausted`; "Twenty guests register the same address at the same time" as `test:player-identity/sc-003` in tests/integration/src/identity/registration.test.ts (`req:player-identity/fr-002#1`, `req:player-identity/fr-003#1`, `req:player-identity/fr-004#1`, `req:player-identity/sc-003#1`) (tag)
- [x] T020 [P] [US1] Test "A guest registers with address and password and is a player with a nickname" as `test:player-identity/fr-001`; "The button is busy while a registration runs, and a second press sends nothing" as `test:player-identity/fr-001-pending`; "The form says that an address is taken or not valid, and keeps it" as `test:player-identity/fr-003-form`; "The form names the broken rule of a password at its field" as `test:player-identity/fr-004-form`; "A guest registers with the keyboard alone" and "A guest registers on a page 320 pixels wide" as `test:player-identity/sc-001` in tests/e2e/src/registration.spec.ts (`req:player-identity/fr-001#1`, `req:player-identity/sc-001#1`) (tag)
- [x] T021 [P] [US1] Test "A registration answers while the mail server is down, and the email follows" as `test:player-identity/fr-015`; "The mail server is down for 61 minutes after a reset was requested" as `test:player-identity/fr-015-outage` in tests/integration/src/identity/emails.test.ts (`req:player-identity/fr-015#1`) (tag)
- [x] T022 [P] [US1] Implement the rules for passwords in apps/api/src/modules/identity/password-rules.ts with the list in apps/api/src/modules/identity/common-passwords.ts (depends on T017) (`req:player-identity/fr-004#1`) (tag)
- [x] T023 [P] [US1] Generate nicknames in apps/api/src/modules/identity/nickname.ts from the lists in apps/api/src/modules/identity/nickname-words.ts (depends on T018) (`req:player-identity/fr-005#1`) (tag)
- [x] T024 [P] [US1] Normalize and check addresses in apps/api/src/modules/identity/email-address.ts (depends on T019) (`req:player-identity/fr-003#1`) (tag)
- [x] T025 [US1] Write and take rows of the queue in apps/api/src/modules/identity/email-queue.ts, create links and send in apps/api/src/modules/identity/send-emails.ts and apps/api/src/modules/identity/links.ts, with the texts in apps/api/src/modules/identity/email-texts.ts, and start the loop in apps/api/src/modules/identity/index.ts (depends on T001) (`req:player-identity/fr-015#1`) (tag)
- [x] T026 [US1] Register in one transaction, with participants, and with the repetition that is not counted, in apps/api/src/modules/identity/register.ts, and add the route in apps/api/src/modules/identity/routes.ts (`req:player-identity/fr-002#1`) (tag)
- [x] T027 [US1] Build the form with the key of the registration in apps/web/src/features/account/register-form.tsx, apps/web/src/features/account/texts.en.ts and apps/web/src/routes/register.tsx (`req:player-identity/fr-001#1`) (tag)

**Checkpoint**: a guest can register and is signed in.

## Phase 4: User Story 2 - Sign in and out (P1)

**Goal**: a player comes back, stays signed in, and ends it.

**Independent test**: sign in from two browsers and sign out everywhere in one.

- [x] T028 [P] [US2] Test "A wrong password and an unknown address get the same answer" as `test:player-identity/fr-006`; "A session is used on days 29, 58 and 87, and again on day 90" as `test:player-identity/fr-006-lifetime`; "The database holds nothing that signs in" as `test:player-identity/fr-007-store`; "The answer to a request with the old session arrives after a new sign-in" as `test:player-identity/fr-007-late`; "A sign-out ends this session, or all of them, and can be repeated" as `test:player-identity/fr-009` in tests/integration/src/identity/sign-in.test.ts (`req:player-identity/fr-006#1`, `req:player-identity/fr-009#1`) (tag)
- [x] T029 [P] [US2] Test "Players stay signed in and sign in without the ephemeral store" as `test:player-identity/sc-004` in tests/integration/src/identity/ephemeral-store.test.ts (`req:player-identity/sc-004#1`) (tag)
- [x] T030 [P] [US2] Test "The page to return to after a sign-in is //evil.example/play" as `test:player-identity/fr-006-return` in apps/web/src/features/account/return-path.test.ts (`req:player-identity/fr-006#1`)
- [x] T031 [P] [US2] Test "Scripts and games do not see the sign-in session" as `test:player-identity/fr-007`; "A guest who opens the account page signs in and returns to it" as `test:player-identity/fr-006-required` in tests/e2e/src/sign-in.spec.ts (`req:player-identity/fr-007#1`) (tag)
- [x] T032 [P] [US2] Test "A player signs out in one tab while another tab shows the wallet" as `test:player-identity/fr-021`, also with `localStorage` switched off and another player in the first tab; "A session that was ended on another device clears the open page with its next request" as `test:player-identity/fr-021-elsewhere` in tests/e2e/src/player-change.spec.ts (`req:player-identity/fr-021#1`) (tag)
- [x] T033 [US2] Sign in with equal work for unknown addresses in apps/api/src/modules/identity/sign-in.ts, and add the route in apps/api/src/modules/identity/routes.ts (`req:player-identity/fr-006#1`) (tag)
- [x] T034 [US2] End one or all sessions in apps/api/src/modules/identity/sign-out.ts, and add the route in apps/api/src/modules/identity/routes.ts (`req:player-identity/fr-009#1`) (tag)
- [x] T035 [P] [US2] Check the page to return to in apps/web/src/features/account/return-path.ts, and use it in apps/web/src/routes/register.tsx (depends on T030) (`req:player-identity/fr-006#1`)
- [x] T036 [P] [US2] Read the account in apps/web/src/features/account/account-query.ts, and build apps/web/src/features/account/sign-in-form.tsx and apps/web/src/routes/sign-in.tsx (depends on T031) (`req:player-identity/fr-006#1`)
- [x] T037 [US2] Write the marker and `changePlayer`, `readMarker` and `watchPlayer` in apps/web/src/features/account/player-change.ts, start the watch in apps/web/src/client.tsx, read the account again on focus without `localStorage`, react to answers for a guest in apps/web/src/router.tsx, and call `changePlayer` in apps/web/src/features/account/register-form.tsx and apps/web/src/features/account/sign-in-form.tsx (`req:player-identity/fr-021#1`) (tag)
- [x] T038 [US2] Build the page of the account with its state and both ways to sign out, which end with `changePlayer`, in apps/web/src/routes/account.tsx, apps/web/src/features/account/account-page.tsx, from the list of sections in apps/web/src/features/account/sections.ts (`req:player-identity/fr-009#1`)

**Checkpoint**: registration and sign-in form the smallest useful delivery.

## Phase 5: User Story 3 - Get back into the account (P1)

**Goal**: a forgotten password is replaced through an email.

**Independent test**: request a link, use it, and try the old password and the link again.

- [ ] T039 [P] [US3] Test "A reset with a link ends all sessions, and a request for an unknown address looks the same" as `test:player-identity/fr-010`; "One reset link is used by two requests at the same instant" as `test:player-identity/fr-010-race` in tests/integration/src/identity/password-reset.test.ts, also with a password that breaks FR-004 (`req:player-identity/fr-010#1`) (tag)
- [ ] T040 [P] [US3] Test "The page for a used or expired link offers a new one" as `test:player-identity/fr-010-page` in tests/e2e/src/account-links.spec.ts (`req:player-identity/fr-010#1`)
- [ ] T041 [US3] Request a reset and set the new password in apps/api/src/modules/identity/reset-password.ts, and add the routes in apps/api/src/modules/identity/routes.ts (`req:player-identity/fr-010#1`) (tag)
- [ ] T042 [US3] Build both forms, with `changePlayer` after a reset, in apps/web/src/routes/reset-password.tsx and apps/web/src/features/account/reset-password-forms.tsx, and take the token out of the address in apps/web/src/features/account/link-token.ts (`req:player-identity/fr-010#1`). Link to it from apps/web/src/features/account/sign-in-form.tsx

## Phase 6: User Story 4 - Confirm the address (P2)

**Goal**: a voluntary confirmation with one bonus.

**Independent test**: use the link twice, change the address, and count the bonus.

- [ ] T043 [P] [US4] Test "The address is confirmed on another device without a sign-in, and a repeated link says so" as `test:player-identity/fr-012`; "Two simultaneous confirmations grant one bonus" as `test:player-identity/fr-013` in tests/integration/src/identity/email-confirmation.test.ts (`req:player-identity/fr-012#1`, `req:player-identity/fr-013#1`) (tag)
- [ ] T044 [P] [US4] Test "A mail scanner opens a confirmation link and never presses the button" as `test:player-identity/fr-012-page` in tests/e2e/src/account-links.spec.ts (`req:player-identity/fr-012#1`)
- [ ] T045 [US4] Confirm and call `grantEmailBonus` in one transaction in apps/api/src/modules/identity/confirm-email.ts, and add the routes for confirming and for a new message in apps/api/src/modules/identity/routes.ts (`req:player-identity/fr-012#1`, `req:player-identity/fr-013#1`) (tag)
- [ ] T046 [US4] Build apps/web/src/routes/confirm-email.tsx and the state of the address in apps/web/src/features/account/email-section.tsx (`req:player-identity/fr-012#1`)

## Phase 7: User Story 5 - Change password and address (P2)

**Goal**: a player replaces either of them.

**Independent test**: compare which address, password and sessions work before and after.

- [ ] T047 [P] [US5] Test "A change of the password signs out all other browsers" as `test:player-identity/fr-011` in tests/integration/src/identity/change-password.test.ts, also with a password that breaks FR-004 (`req:player-identity/fr-011#1`) (tag)
- [ ] T048 [P] [US5] Test "A new address takes effect after its confirmation, and the old one gets a notice" as `test:player-identity/fr-014`; "Two accounts request new@example.com and both confirm it" as `test:player-identity/fr-014-taken`; "An address is confirmed, changed to a second one, and that one is confirmed too" as `test:player-identity/fr-013-change` in tests/integration/src/identity/change-email.test.ts (`req:player-identity/fr-014#1`) (tag)
- [ ] T049 [US5] Change the password in apps/api/src/modules/identity/change-password.ts, and add the route in apps/api/src/modules/identity/routes.ts (`req:player-identity/fr-011#1`) (tag)
- [ ] T050 [US5] Request a change in apps/api/src/modules/identity/change-email.ts, complete it in apps/api/src/modules/identity/confirm-email.ts, and add the route in apps/api/src/modules/identity/routes.ts (depends on T045) (`req:player-identity/fr-014#1`) (tag)
- [ ] T051 [US5] Add both forms to apps/web/src/features/account/password-section.tsx, apps/web/src/features/account/email-section.tsx and apps/web/src/features/account/sections.ts (`req:player-identity/fr-011#1`, `req:player-identity/fr-014#1`)

## Phase 8: User Story 6 - Take the data or leave (P2)

**Goal**: a complete export, and a final deletion.

**Independent test**: export an account with data, delete it, and search for it.

- [ ] T052 [P] [US6] Test "The export has the data of all modules and no secret" as `test:player-identity/fr-016`; "One module cannot deliver its data for an export" as `test:player-identity/fr-016-incomplete` in tests/integration/src/identity/export-account.test.ts (`req:player-identity/fr-016#1`) (tag)
- [ ] T053 [P] [US6] Test "A deletion with the password takes effect at once in all browsers" as `test:player-identity/fr-017`; "A paid session starts while the account is being deleted" as `test:player-identity/fr-017-race`; "After a deletion only records of value remain, and the address is free" as `test:player-identity/fr-018`; "No address and no nickname is left after a deletion" as `test:player-identity/sc-002` in tests/integration/src/identity/close-account.test.ts (`req:player-identity/fr-017#1`, `req:player-identity/fr-018#1`, `req:player-identity/sc-002#1`) (tag)
- [ ] T054 [P] [US6] Test "The page of the deletion says what is lost, asks for the password, and can be cancelled" as `test:player-identity/fr-017-page` in tests/e2e/src/account-page.spec.ts (`req:player-identity/fr-017#1`)
- [ ] T055 [US6] Collect the data of all participants in one read-only transaction in apps/api/src/modules/identity/export-account.ts, and add the route in apps/api/src/modules/identity/routes.ts (`req:player-identity/fr-016#1`) (tag)
- [ ] T056 [US6] Ask, close and erase in apps/api/src/modules/identity/close-account.ts, write `account.closed`, and add the route in apps/api/src/modules/identity/routes.ts (`req:player-identity/fr-017#1`, `req:player-identity/fr-018#1`) (tag)
- [ ] T057 [US6] Add export and deletion, with what is lost, the sentence about backups and `changePlayer` after the deletion, to apps/web/src/features/account/leave-section.tsx, as the last entry of apps/web/src/features/account/sections.ts (`req:player-identity/fr-016#1`, `req:player-identity/fr-017#1`, `req:player-identity/fr-018#1`)

## Phase 9: User Story 7 - Block an account (P3)

**Goal**: an administrator keeps a player away.

**Independent test**: block with an end, and sign in before and after it.

- [ ] T058 [P] [US7] Test "A block ends all sessions, refuses the right password, and hides the player" as `test:player-identity/fr-019`; "A block until 12:00 and sign-ins one millisecond before and exactly at 12:00" as `test:player-identity/fr-019-end`; "A block whose end is the present instant" as `test:player-identity/fr-019-past`, and `blockedAccounts` and `publicAccounts`, in tests/integration/src/identity/blocks.test.ts (`req:player-identity/fr-019#1`) (tag)
- [ ] T059 [US7] Implement `blockAccount`, `unblockAccount`, `blockedAccounts` and `findAccount` in apps/api/src/modules/identity/blocks.ts and apps/api/src/modules/identity/accounts.ts, and export them in apps/api/src/modules/identity/index.ts (`req:player-identity/fr-019#1`) (tag)
- [ ] T060 [US7] Show the end of a block at the sign-in in apps/web/src/features/account/sign-in-form.tsx (`req:player-identity/fr-019#1`)

## Phase 10: Polish

- [ ] T061 [P] Remove expired rows every hour in apps/api/src/modules/identity/clean-up.ts, by the table of [data-model.md](data-model.md#deletion-and-retention), with a test in tests/integration/src/identity/clean-up.test.ts
- [ ] T062 [P] Add the settings to infrastructure/stacks/api.yaml and infrastructure/stacks/web.yaml, and the credentials to infrastructure/operations/src/inventory.ts and infrastructure/operations/src/credentials.ts, with the tests in tests/infrastructure/src/definitions.test.ts. Open: `SMTP_URL` and `MAIL_FROM`, which wait for the mail provider. The key of the gateway and the addresses are done
- [ ] T063 [P] Check all five pages with axe in both themes in tests/e2e/src/account-page.spec.ts
- [ ] T064 [P] Update docs/architecture/overview.md, docs/architecture/data.md, docs/infrastructure/security.md, SECURITY.md and .specify/memory/stack.md
- [ ] T065 Replace the stand-ins for wallet, outbox, switches and shell in apps/api/src/main.ts and tests/integration/src/identity/start-identity.ts by the real modules
- [ ] T066 Let a person read both word lists in apps/api/src/modules/identity/nickname-words.ts, and review the assertions of the tests
- [ ] T067 Follow quickstart.md from an empty checkout
- [ ] T068 Run `pnpm verify`, `specknit lint` and `specknit trace` until each exits 0

## Dependencies

- Setup, then the foundational phase, then the stories. Inside of a story, tests come before the code.
- Story 1 gives all others their accounts. Until it exists, their tests create an account directly in the database.
- Story 5 completes the confirmation of story 4 in the same file, so it comes after it. Stories 3, 6 and 7 are independent of each other, but all of them add
  routes to `apps/api/src/modules/identity/routes.ts`, one after the other.
- T065 waits for the features under Prerequisites. Everything before it can be done without them.

## Parallel work

- In the foundational phase: gateway in the web application (T007, T009), hashing (T012) and limits (T014, T015).
- In story 1: T017 to T021, then T022 to T024.

## Smallest useful delivery

Stories 1 and 2: accounts with sign-in. Story 3 has to follow before real players are invited, because a forgotten password would otherwise be the end of an account.

## Tags that are still to be set

The code of FR-001 and all its tests exist. The switch for the registration is missing in the platform itself, and the tests replace it. The tags follow in
the pull request that connects `requirePartOpen` of 023 in apps/api/src/main.ts:

| Tag | Place |
|---|---|
| `impl:player-identity/fr-001` | `RegisterForm` in apps/web/src/features/account/register-form.tsx |
| `test:player-identity/fr-001` | "A guest registers with address and password and is a player with a nickname" in tests/e2e/src/registration.spec.ts |
| `test:player-identity/fr-001-pending` | "The button is busy while a registration runs, …" in tests/e2e/src/registration.spec.ts |
| `test:player-identity/fr-001-closed` | "refuses a registration while it is switched off, …" in tests/integration/src/identity/registration.test.ts |

The API can do everything of FR-010 to FR-014 and FR-016 to FR-019, and the tests of it exist. But a player cannot reach it yet: the pages of T040, T042, T044, T046,
T051, T054 and T057 are missing, and administrators cannot block anybody before the administrative routes of 023 exist. The tags for FR-010 to FR-018 follow in the pull request with
these pages, together with the tags `fr-010-page`, `fr-012-page` and `fr-017-page` for the tests in the browser, and those for FR-019 with the routes:

| Tag | Place |
|---|---|
| `impl:player-identity/fr-010` | `resetPassword` in apps/api/src/modules/identity/reset-password.ts |
| `test:player-identity/fr-010` | "A reset of the password" in tests/integration/src/identity/password-reset.test.ts |
| `test:player-identity/fr-010-race` | "sets one password when two requests use one link at the same instant" in tests/integration/src/identity/password-reset.test.ts |
| `impl:player-identity/fr-011` | `changePassword` in apps/api/src/modules/identity/change-password.ts |
| `test:player-identity/fr-011` | "A change of the password" in tests/integration/src/identity/change-password.test.ts |
| `impl:player-identity/fr-012` | `confirmEmail` in apps/api/src/modules/identity/confirm-email.ts |
| `test:player-identity/fr-012` | "The link for confirmation" in tests/integration/src/identity/email-confirmation.test.ts |
| `impl:player-identity/fr-013` | The call of `grantEmailBonus` in apps/api/src/modules/identity/confirm-email.ts |
| `test:player-identity/fr-013` | "The bonus for a confirmed address" in tests/integration/src/identity/email-confirmation.test.ts |
| `test:player-identity/fr-013-change` | "The bonus after a change of the address" in tests/integration/src/identity/change-email.test.ts |
| `impl:player-identity/fr-014` | `requestEmailChange` in apps/api/src/modules/identity/change-email.ts |
| `test:player-identity/fr-014` | "A change of the address" in tests/integration/src/identity/change-email.test.ts |
| `test:player-identity/fr-014-taken` | "gives an address to the first of two accounts that confirm it" in tests/integration/src/identity/change-email.test.ts |
| `impl:player-identity/fr-016` | `exportAccount` in apps/api/src/modules/identity/export-account.ts |
| `test:player-identity/fr-016` | "An export" in tests/integration/src/identity/export-account.test.ts |
| `test:player-identity/fr-016-incomplete` | "fails as a whole if one module cannot deliver its data" in tests/integration/src/identity/export-account.test.ts |
| `impl:player-identity/fr-017` | `closeAccount` in apps/api/src/modules/identity/close-account.ts |
| `test:player-identity/fr-017` | "A deletion" in tests/integration/src/identity/close-account.test.ts |
| `test:player-identity/fr-017-race` | "never lets a deletion and the start of a paid session both succeed" in tests/integration/src/identity/close-account.test.ts |
| `impl:player-identity/fr-018` | `erase` in apps/api/src/modules/identity/close-account.ts |
| `test:player-identity/fr-018` | "After a deletion" in tests/integration/src/identity/close-account.test.ts |
| `impl:player-identity/fr-019` | `createBlocks` in apps/api/src/modules/identity/blocks.ts |
| `test:player-identity/fr-019` | "A block" in tests/integration/src/identity/blocks.test.ts |
| `test:player-identity/fr-019-end` | "stops by itself exactly at its end" in tests/integration/src/identity/blocks.test.ts |
| `test:player-identity/fr-019-past` | "refuses an end that is not in the future, without any effect" in tests/integration/src/identity/blocks.test.ts |

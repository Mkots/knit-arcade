# Tasks: Daily Rewards

**Input**: Design documents from `/specs/014-daily-rewards/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. The tests of a phase are written first and fail before the code exists.

## Prerequisites

The owner has to accept the proposed decisions 0031, 0032, 0033, 0034, 0036 and 0037 before the first task, and 0030 before user story 5.

| Feature | What is needed | Kind | Earlier start |
|---|---|---|---|
| 003 player identity | `requireActiveAccount`, `lockAccount`, `AccountParticipant`, the gateway, sign-in pages | Runtime | An account table with id, state and registration, and both functions, are enough for phases 1 to 7 without the browser |
| 008 wallet | `post`, `balances`, `lockWallets`, kinds `level_reward`, `reward_bundle`, `calendar_buyback`, and the test setup with a clock | Runtime | None. Value needs the real ledger |
| 015 shop | `grantItem` | Runtime, only for user story 4 | A stand-in in the tests that throws or records. The other stories pass bundles without items |
| 023 content management | The endpoint for definitions, which calls `applyDefinition` and checks versions, and the schemas of texts and pictures | Runtime, only for user story 5 | The tests call `applyDefinition` directly |
| 025 app shell | Dialog, placeholders, notices, navigation, catalogs of texts | Runtime for the pages | None |
| 028 platform quality | `fast-check` in the catalog of pnpm | Development | Add it with the first feature that needs it |

009, 011, 012 and 013 need this feature: the foundational phase and user stories 2 and 4.

## Phase 1: Setup

- [ ] T001 [P] Write the schemas of the HTTP contract in packages/contracts/src/daily-rewards.ts and export them in packages/contracts/src/index.ts
- [ ] T002 [P] Create the tables `reward_grant`, `booster`, `calendar_day` and `calendar_theme` with the constraints of data-model.md in packages/database/src/migrations/<next>-daily-rewards.ts, list the migration in packages/database/src/migrate.ts, and generate packages/database/src/generated/types.ts
- [ ] T003 Write the setup with a real database, real accounts and wallet, a clock that the test sets, and a stand-in for items in tests/integration/src/daily-rewards/setup.ts

## Phase 2: Foundational

**Purpose**: Rules, boosters and bundles, which every story uses.

- [ ] T004 [P] Test "Days 7, 14, 21 and 28 have a booster next to the stitches" (test:daily-rewards/fr-002), "A missed day costs twice its stitches, and 200 more with a booster" (test:daily-rewards/fr-007), "No day returns more than half of its price" (test:daily-rewards/sc-003), "100 boosters in any order lose no time" (test:daily-rewards/sc-004) in apps/api/src/modules/daily-rewards/rules.test.ts. The order of boosters is a property with random sequences (`req:daily-rewards/fr-002#1`, `req:daily-rewards/fr-007#1`, `req:daily-rewards/sc-003#1`, `req:daily-rewards/sc-004#1`) (tag)
- [ ] T005 [P] Test "A booster of each kind lasts 24 hours with 1500 permille" (test:daily-rewards/fr-013), "A booster starts at once, or after the last one of its kind" (test:daily-rewards/fr-014) in tests/integration/src/daily-rewards/boosters.test.ts. Include a booster over the end of a season (`req:daily-rewards/fr-013#1`, `req:daily-rewards/fr-014#1`) (tag)
- [ ] T006 Test "Grant an XP booster at the exact end of the active one" (test:daily-rewards/fr-014-end) in tests/integration/src/daily-rewards/boosters.test.ts (`req:daily-rewards/fr-014#1`)
- [ ] T007 Test "Grant two XP boosters at the same time" (test:daily-rewards/fr-014-parallel) in tests/integration/src/daily-rewards/boosters.test.ts (`req:daily-rewards/fr-014#1`)
- [ ] T008 Test "A bundle that is granted twice exists once" (test:daily-rewards/fr-012) in tests/integration/src/daily-rewards/bundles.test.ts (`req:daily-rewards/fr-012#1`) (tag)
- [ ] T009 Test "Grant a bundle with only a booster" (test:daily-rewards/fr-012-booster-only) in tests/integration/src/daily-rewards/bundles.test.ts (`req:daily-rewards/fr-012#1`)
- [ ] T010 Write the pure rules for rewards, prices, states of days and the next booster in apps/api/src/modules/daily-rewards/rules.ts (`req:daily-rewards/fr-002#1`, `req:daily-rewards/fr-007#1`) (tag)
- [ ] T011 Append boosters under the lock of the account in apps/api/src/modules/daily-rewards/boosters.ts (`req:daily-rewards/fr-013#1`, `req:daily-rewards/fr-014#1`) (tag)
- [ ] T012 Grant bundles with stitches and boosters once for each source key, skip parts of 0, and export the module in apps/api/src/modules/daily-rewards/bundles.ts and apps/api/src/modules/daily-rewards/index.ts (`req:daily-rewards/fr-012#1`) (tag)

**Checkpoint**: Quests and achievements can grant their rewards.

## Phase 3: User Story 1 - Claim the reward of today (P1)

**Goal**: A player sees the month and claims today. **Independent test**: set the clock to a day, claim, and compare balance, boosters and state.

- [ ] T013 [P] [US1] Test "A player opens the calendar and sees one reward for each day of the month" (test:daily-rewards/fr-001), "A player claims the reward of today" (test:daily-rewards/fr-003), "A blocked player claims the reward of today and is refused" (test:daily-rewards/fr-003-blocked), "A player claims every day of months with 28 to 31 days" (test:daily-rewards/sc-001) in tests/integration/src/daily-rewards/claims.test.ts. Include months of 28, 29, 30 and 31 days (`req:daily-rewards/fr-001#1`, `req:daily-rewards/fr-003#1`, `req:daily-rewards/sc-001#1`) (tag)
- [ ] T014 [P] [US1] Test "Each day shows its state in words, and the page shows the end of the day and the month" (test:daily-rewards/fr-010), "A placeholder stands for the calendar while it loads" (test:daily-rewards/fr-010-loading), "The calendar does not answer, and the player can try again" (test:daily-rewards/fr-010-unavailable), "The whole month can be used at 320 pixels" (test:daily-rewards/fr-010-phone), "A guest opens the page and is led to the sign-in and the registration" (test:daily-rewards/fr-003-guest) in tests/e2e/src/rewards.spec.ts. The test of the small screen counts for the project `phone` (`req:daily-rewards/fr-010#1`, `req:daily-rewards/fr-003#1`) (tag)
- [ ] T015 [US1] Test "Ask for the reward of 29 February 2027" (test:daily-rewards/fr-001-missing-day) in tests/integration/src/daily-rewards/claims.test.ts (`req:daily-rewards/fr-001#1`)
- [ ] T016 [US1] Test "Claim the 9th one millisecond after the 9th has ended" (test:daily-rewards/fr-003-midnight) in tests/integration/src/daily-rewards/claims.test.ts (`req:daily-rewards/fr-003#1`)
- [ ] T017 [US1] Test "Claim the same day from two tabs at the same time" (test:daily-rewards/fr-004) in tests/integration/src/daily-rewards/claims.test.ts (`req:daily-rewards/fr-004#1`) (tag)
- [ ] T018 [US1] Test "Repeat a claim with the same key after midnight" (test:daily-rewards/fr-004-replay) in tests/integration/src/daily-rewards/claims.test.ts (`req:daily-rewards/fr-004#1`)
- [ ] T019 [US1] Read the month of a player and claim a day in apps/api/src/modules/daily-rewards/calendar.ts (`req:daily-rewards/fr-001#1`, `req:daily-rewards/fr-003#1`, `req:daily-rewards/fr-004#1`) (tag)
- [ ] T020 [US1] Offer `GET /v1/calendar` and the claim in apps/api/src/modules/daily-rewards/routes.ts, and connect the module in apps/api/src/app.ts and apps/api/src/main.ts (`req:daily-rewards/fr-003#1`)
- [ ] T021 [US1] Show the calendar with its states, the claim with one key for each press, and the page for a guest in apps/web/src/routes/rewards.tsx, apps/web/src/features/calendar/calendar-section.tsx, apps/web/src/features/calendar/calendar-day.tsx, apps/web/src/features/calendar/calendar-queries.ts, apps/web/src/texts/rewards.ts and apps/web/src/texts/errors.ts (`req:daily-rewards/fr-010#1`) (tag)

**Checkpoint**: The calendar works without buying back and without a theme.

## Phase 4: User Story 2 - Use boosters (P1)

**Goal**: Other features ask which booster counts, and players see it. **Independent test**: grant three boosters and ask at chosen instants.

- [ ] T022 [P] [US2] Test "A booster counts at its exact start and no longer at its exact end" (test:daily-rewards/fr-015) in tests/integration/src/daily-rewards/effective-booster.test.ts. Include both kinds and an unknown account (`req:daily-rewards/fr-015#1`) (tag)
- [ ] T023 [P] [US2] Test "A player sees what is boosted and until when" (test:daily-rewards/fr-016) in tests/e2e/src/rewards-boosters.spec.ts. Include none, one and both kinds (`req:daily-rewards/fr-016#1`) (tag)
- [ ] T024 [US2] Test "Grant a loyalty booster after the charge and before the settlement" (test:daily-rewards/fr-015-later) in tests/integration/src/daily-rewards/effective-booster.test.ts (`req:daily-rewards/fr-015#1`)
- [ ] T025 [US2] Answer the effective booster for an instant, and the active ones, in apps/api/src/modules/daily-rewards/boosters.ts (`req:daily-rewards/fr-015#1`) (tag)
- [ ] T026 [US2] Offer `GET /v1/boosters` in apps/api/src/modules/daily-rewards/routes.ts (`req:daily-rewards/fr-016#1`)
- [ ] T027 [US2] Show active boosters with their end and what they count for in apps/web/src/features/boosters/booster-status.tsx, and use it in apps/web/src/routes/rewards.tsx (`req:daily-rewards/fr-016#1`) (tag)

## Phase 5: User Story 3 - Buy back a missed day (P2)

**Goal**: A missed day is bought with stitches. **Independent test**: skip two days, buy one, and compare ledger, boosters and states. Needs the calendar of user story 1.

- [ ] T028 [P] [US3] Test "A player buys back a missed day of this month" (test:daily-rewards/fr-005), "The price is debited and the reward is granted together" (test:daily-rewards/fr-008), "50 simultaneous attempts receive one reward" (test:daily-rewards/sc-002) in tests/integration/src/daily-rewards/buy-back.test.ts. Include claiming and buying back, and days that are claimed, upcoming or before the registration (`req:daily-rewards/fr-005#1`, `req:daily-rewards/fr-008#1`, `req:daily-rewards/sc-002#1`) (tag)
- [ ] T029 [P] [US3] Test "A player sees price, reward and balance, and cancels without a debit" (test:daily-rewards/fr-009), "A player buys back a day with the keyboard only" (test:daily-rewards/fr-009-keyboard) in tests/e2e/src/rewards-buy-back.spec.ts. Include too few stitches (`req:daily-rewards/fr-009#1`) (tag)
- [ ] T030 [US3] Test "Register on 31 January at 23:00 UTC" (test:daily-rewards/fr-005-registration) in tests/integration/src/daily-rewards/buy-back.test.ts (`req:daily-rewards/fr-005#1`)
- [ ] T031 [US3] Test "Buy back 31 January on 1 February at 00:00 UTC" (test:daily-rewards/fr-006) in tests/integration/src/daily-rewards/buy-back.test.ts (`req:daily-rewards/fr-006#1`) (tag)
- [ ] T032 [US3] Test "Buy back day 7 with 335 stitches" (test:daily-rewards/fr-008-short) in tests/integration/src/daily-rewards/buy-back.test.ts (`req:daily-rewards/fr-008#1`)
- [ ] T033 [US3] Test "Buy back two days at the same time with stitches for only one" (test:daily-rewards/fr-008-race) in tests/integration/src/daily-rewards/buy-back.test.ts (`req:daily-rewards/fr-008#1`)
- [ ] T034 [US3] Buy back a day with the price posted before the reward in apps/api/src/modules/daily-rewards/calendar.ts (depends on T019) (`req:daily-rewards/fr-005#1`, `req:daily-rewards/fr-006#1`, `req:daily-rewards/fr-008#1`) (tag)
- [ ] T035 [US3] Offer the buy-back in apps/api/src/modules/daily-rewards/routes.ts (depends on T020) (`req:daily-rewards/fr-008#1`)
- [ ] T036 [US3] Confirm price, reward and balance in apps/web/src/features/calendar/buy-back-dialog.tsx, and open it from apps/web/src/features/calendar/calendar-day.tsx (depends on T021) (`req:daily-rewards/fr-009#1`) (tag)

## Phase 6: User Story 4 - Receive rewards from other features (P2)

**Goal**: Levels can grant beads and items, and no source can grant too much. **Independent test**: grant bundles of each source, repeat them, and interrupt one.

- [ ] T037 [US4] Test "A quest with beads is refused as a whole, and a level with beads is granted" (test:daily-rewards/fr-011), "The last part of a bundle fails, and none of its parts is granted" (test:daily-rewards/fr-012-failure) in tests/integration/src/daily-rewards/bundle-sources.test.ts (`req:daily-rewards/fr-011#1`, `req:daily-rewards/fr-012#1`) (tag)
- [ ] T038 [US4] Test "Grant the same source key with other content" (test:daily-rewards/fr-012-conflict) in tests/integration/src/daily-rewards/bundle-sources.test.ts (`req:daily-rewards/fr-012#1`)
- [ ] T039 [US4] Test "Grant a bundle for a player who was blocked during a session" (test:daily-rewards/fr-012-blocked) in tests/integration/src/daily-rewards/bundle-sources.test.ts (`req:daily-rewards/fr-012#1`)
- [ ] T040 [US4] Refuse content that the source does not allow, and grant beads and items of levels, in apps/api/src/modules/daily-rewards/bundles.ts and apps/api/src/modules/daily-rewards/rules.ts (`req:daily-rewards/fr-011#1`) (tag)

## Phase 7: User Story 5 - Decorate a month (P3)

**Goal**: A month has its own name, texts and pictures. **Independent test**: accept a theme, open the calendar, and compare the rewards with a month without one.

- [ ] T041 [P] [US5] Test "A theme is accepted, and one with an amount is refused" (test:daily-rewards/fr-017) in tests/integration/src/daily-rewards/themes.test.ts. Include unknown fields, a taken month, a day that does not exist, unchanged rewards, the parameter `locale` with its fallback, and complete addresses of pictures. The examples of contracts/calendar-definition.md are the first two documents (`req:daily-rewards/fr-017#1`) (tag)
- [ ] T042 [P] [US5] Test "A month without a theme shows the default one" (test:daily-rewards/fr-018) in tests/e2e/src/rewards-theme.spec.ts. Include a theme with missing texts and pictures (`req:daily-rewards/fr-018#1`) (tag)
- [ ] T043 [US5] Accept definitions of kind `calendar` in apps/api/src/modules/daily-rewards/themes.ts, and register the kind in apps/api/src/main.ts (`req:daily-rewards/fr-017#1`) (tag)
- [ ] T044 [US5] Add the theme in the language of `locale` and with complete addresses of its pictures to the calendar in apps/api/src/modules/daily-rewards/calendar.ts and apps/api/src/modules/daily-rewards/routes.ts (depends on T019) (`req:daily-rewards/fr-018#1`)
- [ ] T045 [US5] Show the theme and the default for each missing part in apps/web/src/features/calendar/calendar-section.tsx, apps/web/src/features/calendar/calendar-day.tsx and apps/web/src/texts/rewards.ts (depends on T021) (`req:daily-rewards/fr-018#1`) (tag)

## Phase 8: Data of an account

- [ ] T046 Test "The export has days, bundles and boosters" (test:daily-rewards/fr-019), "After the deletion nothing of the player is left here" (test:daily-rewards/fr-020) in tests/integration/src/daily-rewards/account.test.ts (`req:daily-rewards/fr-019#1`, `req:daily-rewards/fr-020#1`) (tag)
- [ ] T047 Test "Grant the bundle of a quest after the account was deleted" (test:daily-rewards/fr-020-late) in tests/integration/src/daily-rewards/account.test.ts (`req:daily-rewards/fr-020#1`)
- [ ] T048 Export and delete days, boosters and bundles in apps/api/src/modules/daily-rewards/account-participant.ts, and pass the participant in apps/api/src/main.ts (`req:daily-rewards/fr-019#1`, `req:daily-rewards/fr-020#1`) (tag)
- [ ] T049 Answer "nothing granted" for a deleted account in apps/api/src/modules/daily-rewards/bundles.ts (`req:daily-rewards/fr-020#1`)

## Phase 9: Polish

- [ ] T050 [P] Describe the module and its state in docs/architecture/overview.md
- [ ] T051 Review the assertions independently of their author, and resolve the findings
- [ ] T052 Follow quickstart.md by hand, including the two outcomes that no test checks
- [ ] T053 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace --feature daily-rewards` until each exits 0

## Dependencies

- Setup, then the foundational phase, then the stories. Stories 1, 2, 4 and 5 are independent of each other in their tests of the API.
- Story 3 and the page of story 5 extend the calendar of story 1. The tasks name what they wait for.
- Phase 8 needs the tables and the bundles. It has to be done before the first release, because the deletion of an account has to be complete.

## Parallel work

- T001 and T002. T004 and T005. The API test and the browser test of each story.
- After the foundational phase, one person can build story 1 with story 3, and another one stories 2 and 4. Both change `routes.ts`, so these tasks follow each other.

## Smallest useful delivery

The foundational phase, story 1 and phase 8: a calendar that can be claimed. Story 2 follows before any booster is worth something.

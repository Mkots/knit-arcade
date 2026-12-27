# Tasks: Currency Exchange

**Input**: Design documents from `/specs/010-currency-exchange/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. A test is written before the code that it checks, and fails first.

## Prerequisites

The owner accepts ADR-0032, ADR-0033, ADR-0034, ADR-0036 and ADR-0037 before the first task.

| Feature | What is needed | Kind | Earlier start with |
|---|---|---|---|
| Wallet (008) | Phases 1 and 2: `post`, `lockWallets`, `balances`. For the interface also its page (T023 there) | Run time | None. It comes first |
| Player identity (003) | `requireActiveAccount`, the interface of participants, the sign-in of a request | Run time | What the wallet uses for its tests |
| Content management (023) | `requirePartOpen` | Run time | A function that is passed in and is always open. The test of the switch passes a closed one |
| Shop (015) | The constant `ITEM_PRICES` with the price of each rarity | Run time | The file with the prices alone, which the shop owns |
| App shell (025) | States of sections, catalogs of texts | Run time, only for the interface | None |

## Phase 1: Setup

- [x] T001 Write the schemas of the HTTP contract in packages/contracts/src/exchange.ts, export them from packages/contracts/src/index.ts, and add the entry `./exchange` to apps/api/package.json

## Phase 2: Foundational

- [x] T002 Test the rules for all allowed amounts, and with `fast-check` for others, in apps/api/src/modules/exchange/rules.test.ts: "100 stitches give 5 beads, whatever level, season and booster" as test:currency-exchange/fr-001 (`req:currency-exchange/fr-001#1`) (tag)
- [x] T003 [P] Write rate, step, limit and their pure functions in apps/api/src/modules/exchange/rules.ts (`req:currency-exchange/fr-001#1`) (tag)
- [x] T004 [P] Create the table of data-model.md in packages/database/src/migrations/<next>-create-currency-exchange.ts, list it in packages/database/src/migrate.ts, and generate packages/database/src/generated/types.ts

**Checkpoint**: The rules can be used by the simulations of platform quality.

## Phase 3: User Story 1 - Exchange stitches into beads (P1)

**Goal**: Stitches become beads, completely and once. **Independent test**: 1000 stitches, exchange 300, compare balances and history.

- [ ] T005 [P] [US1] Test the exchange through its path in tests/integration/src/exchange.test.ts: "Exchange 0, −100, 50, 150 and 100.5 stitches" as test:currency-exchange/fr-002; "300 stitches become 15 beads in one transaction, and a failure changes neither balance" as test:currency-exchange/fr-003; "Exchange 100 stitches with a balance of exactly 100" as test:currency-exchange/fr-003-exact; "A purchase takes the stitches between preview and confirmation" as test:currency-exchange/fr-003-outdated; "No path of the platform and no transaction leads from beads to stitches" as test:currency-exchange/fr-005; "A repeated key returns the first result with the balances of the first time, also at the same time" as test:currency-exchange/fr-006; "An exchange of yesterday is repeated today with the same key" as test:currency-exchange/fr-006-next-day; "The same key arrives with 200 instead of 100 stitches" as test:currency-exchange/fr-006-conflict; "The confirmation names 6 beads for 100 stitches" as test:currency-exchange/fr-007; "A guest is refused, and a player only reaches their own wallet" as test:currency-exchange/fr-010; "A blocked player asks for an exchange" as test:currency-exchange/fr-010-blocked; "XP, stitches, quests, achievements and tournaments are the same after an exchange" as test:currency-exchange/fr-012; "A new exchange is refused while the exchange is switched off" as test:currency-exchange/fr-014; "An exchange is repeated after the exchange was switched off" as test:currency-exchange/fr-014-repeated (`req:currency-exchange/fr-002#1`, `req:currency-exchange/fr-003#1`, `req:currency-exchange/fr-005#1`, `req:currency-exchange/fr-006#1`, `req:currency-exchange/fr-007#1`, `req:currency-exchange/fr-010#1`, `req:currency-exchange/fr-012#1`, `req:currency-exchange/fr-014#1`) (tag)
- [x] T006 [P] [US1] Test generated requests against a simple model in tests/integration/src/exchange-properties.test.ts: "1000 random requests leave 20 stitches for each bead" as test:currency-exchange/sc-002 (`req:currency-exchange/sc-002#1`) (tag)
- [ ] T007 [US1] Implement the exchange as plan.md describes it, without an event and without a way back, in apps/api/src/modules/exchange/exchange.ts (`req:currency-exchange/fr-002#1`, `req:currency-exchange/fr-003#1`, `req:currency-exchange/fr-005#1`, `req:currency-exchange/fr-006#1`, `req:currency-exchange/fr-007#1`, `req:currency-exchange/fr-010#1`, `req:currency-exchange/fr-012#1`, `req:currency-exchange/fr-014#1`) (tag)
- [x] T008 [US1] Remove the rows of a deleted account in apps/api/src/modules/exchange/participant.ts, with a test in tests/integration/src/exchange-deletion.test.ts (`req:currency-exchange/fr-010#1`)
- [x] T009 [US1] Answer `POST /v1/exchange` with its refusals in apps/api/src/modules/exchange/routes.ts, export the module from apps/api/src/modules/exchange/index.ts, and mount it in apps/api/src/app.ts and apps/api/src/main.ts (`req:currency-exchange/fr-003#1`, `req:currency-exchange/fr-007#1`, `req:currency-exchange/fr-010#1`)

**Checkpoint**: The exchange works without an interface and without the daily limit.

## Phase 4: User Story 2 - Decide with open eyes (P1)

**Goal**: The player sees effect, finality and comparison before confirming. **Independent test**: compare every number of the section with the rules.

- [ ] T010 [US2] Test section and dialog in tests/e2e/src/exchange.spec.ts, with axe, the keyboard and 320 pixels: "The page shows a new preview after its beads were outdated" as test:currency-exchange/fr-007-preview; "The section shows rate, balances, rest of the limit, its next start and the largest amount" as test:currency-exchange/fr-008; "A player with 99 stitches opens the page" as test:currency-exchange/fr-008-too-few; "The balances cannot be read" as test:currency-exchange/fr-008-unavailable; "The preview shows both balances afterwards and that nothing can be undone, and changes nothing" as test:currency-exchange/fr-009; "Every rarity of the shop is there with its price and its worth in beads" as test:currency-exchange/fr-011; "Amount, preview and confirmation work without a mouse, and results are announced", "Amount, preview and confirmation fit a width of 320 pixels" as test:currency-exchange/fr-013; "The section says that the exchange is switched off, and has no button" as test:currency-exchange/fr-014-page; "The result is unknown, the section says so, and reads balances and history before the next exchange" as test:currency-exchange/fr-015; "The answer is lost, and the player closes the dialog and opens it again" as test:currency-exchange/fr-015-closed (`req:currency-exchange/fr-007#1`, `req:currency-exchange/fr-014#1`), (`req:currency-exchange/fr-008#1`, `req:currency-exchange/fr-009#1`, `req:currency-exchange/fr-011#1`, `req:currency-exchange/fr-013#1`, `req:currency-exchange/fr-015#1`) (tag)
- [x] T011 [US2] Calculate state, comparison and preview in apps/api/src/modules/exchange/state.ts (`req:currency-exchange/fr-008#1`, `req:currency-exchange/fr-009#1`, `req:currency-exchange/fr-011#1`)
- [x] T012 [US2] Answer `GET /v1/exchange` and `GET /v1/exchange/quote` in apps/api/src/modules/exchange/routes.ts (depends on T009) (`req:currency-exchange/fr-008#1`, `req:currency-exchange/fr-009#1`, `req:currency-exchange/fr-011#1`)
- [ ] T013 [US2] Show state, amount and reasons in apps/web/src/features/exchange/exchange-section.tsx, apps/web/src/features/exchange/exchange-form.tsx, apps/web/src/features/exchange/get-exchange.ts and apps/web/src/texts/exchange.ts, and add the section to apps/web/src/routes/wallet.tsx (`req:currency-exchange/fr-014#1`), (`req:currency-exchange/fr-008#1`) (tag)
- [x] T014 [P] [US2] Show the comparison with a link to the shop in apps/web/src/features/exchange/comparison.tsx (`req:currency-exchange/fr-011#1`) (tag)
- [x] T015 [P] [US2] Show the preview with both balances and the note that it is final in apps/web/src/features/exchange/preview.tsx (`req:currency-exchange/fr-009#1`) (tag)
- [x] T016 [US2] Confirm in a dialog with a key, ask for a new preview after an outdated one, and announce preview, result and refusal, in apps/web/src/features/exchange/confirm-exchange.tsx (`req:currency-exchange/fr-007#1`), (`req:currency-exchange/fr-013#1`) (tag)

- [x] T017 [US2] Keep key and amounts while the result is unknown, offer only the repetition, and read state, wallet and history before the next key, in apps/web/src/features/exchange/pending-exchange.ts, apps/web/src/features/exchange/confirm-exchange.tsx and apps/web/src/features/exchange/exchange-section.tsx (`req:currency-exchange/fr-015#1`) (tag)

## Phase 5: User Story 3 - Know the daily limit (P2)

**Goal**: 10 000 stitches a day, also under pressure. **Independent test**: use up the limit, try again, next day.

- [x] T018 [US3] Test the limit with a set clock and behind a held lock in tests/integration/src/exchange-limit.test.ts: "10 000 stitches on a new day, then 100 more" as test:currency-exchange/fr-004; "Two exchanges of 6000 stitches at the same time" as test:currency-exchange/fr-004-concurrent; "Exchanges of 10 000 stitches at 23:59:59.999 and at 00:00:00.000 UTC" as test:currency-exchange/fr-004-midnight; "50 exchanges of 1000 stitches at the same time stay within the limit" as test:currency-exchange/sc-001 (`req:currency-exchange/fr-004#1`, `req:currency-exchange/sc-001#1`) (tag)
- [x] T019 [US3] Add up the day under the lock of the wallet and refuse what exceeds it in apps/api/src/modules/exchange/daily-limit.ts, and call it from apps/api/src/modules/exchange/exchange.ts (depends on T007) (`req:currency-exchange/fr-004#1`) (tag)
- [x] T020 [US3] Add the rest of the day, its next start and the largest amount to apps/api/src/modules/exchange/state.ts and apps/web/src/features/exchange/exchange-section.tsx (depends on T011, T013) (`req:currency-exchange/fr-004#1`, `req:currency-exchange/fr-008#1`)

## Phase 6: Polish

- [x] T021 [P] Add the module to docs/architecture/overview.md
- [ ] T022 Follow quickstart.md, and correct it where it is wrong
- [x] T023 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace`, and expect all three to pass

## What is still missing

| Requirement | Missing | Tags to set |
|---|---|---|
| FR-014 | 023 has to bring `requirePartOpen` with the switch for the exchange. Until then, apps/api/src/main.ts passes a stand-in that is always open. The exchange, its preview and the page ask it already | `impl` above the call of `requirePartOpen` in apps/api/src/modules/exchange/exchange.ts. `fr-014` and `fr-014-repeated` above the two tests of the group "While the exchange is switched off" in tests/integration/src/exchange.test.ts, and `fr-014-page` above its test in tests/e2e/src/exchange.spec.ts, with the real switch in place of the simulated one. This also finishes T005, T007, T010 and T013 |

FR-012 is tested by comparing every table of the platform before and after an exchange, so XP, quests, achievements and tournaments are covered as soon as they exist.

T022: the steps of quickstart.md run as automated tests. The check by a person, above all steps 2 and 3, is open.

## Dependencies and Order

- Phase 2 blocks the stories. Story 3 changes files of both others and comes last.
- T006 checks the daily limit as well, and T010 its rest. Both pass only after story 3.
- The exchange is released only when all three stories are done, because the limit protects the economy. Until then its switch stays off.

**Parallel work**: T003 and T004. T005 and T006. T014 and T015.

**Smallest useful delivery**: all three stories.

# Tasks: Shop

**Input**: Design documents from `/specs/015-shop/`

**Tests** are written before the code that they check, and have to fail first. Open tasks and what they wait for are at the end.

## Prerequisites

| Feature | Needed | Kind | Earlier start with |
|---|---|---|---|
| player-identity | `AccountParticipant`, `requireActiveAccount`, gateway, sign-in in the tests | Runtime | The interface and a stand-in with two accounts |
| wallet | `lockWallets`, `balances`, `post`, optional `details` in the error envelope, the kinds `shop_purchase` and `item_compensation` | Runtime | None for purchases. The tests need the real ledger |
| content-management | `requirePartOpen`, `DefinitionKind` with `shipped` definitions, order of versions | Runtime for story 5 | A stand-in that says "open". The composition root applies the shipped items itself. Both need no content management |
| game-catalog | `MEDIA_PUBLIC_URL` | Runtime for story 5 | The setting alone |
| player-profile | `/profile` as the target of a link | Runtime, weak | The link alone |
| app-shell | Dialog, notices, states of sections, themes, catalogs of texts | Runtime for the page | Plain elements |
| platform-quality | `fast-check`, builders of test data, clock as an argument | Development | Own seeded generator |
| daily-rewards, progression | They call `grantItem` | None here | Calls from tests |

The 17 original pictures of the platform have to be drawn. Until then, neutral placeholders of the same size stand in, and the feature is not finished.

The implementation waits for the acceptance of the proposed decisions that [plan.md](./plan.md) names.

`<next>` is the next free number of a migration at the time of the merge. (tag) marks the one task that sets the tag of a requirement in the code, and the one that sets it in the tests.

## Phase 1: Setup

- [x] T001 [P] Define requests, answers and the document of an item, as both contracts say, in packages/contracts/src/shop.ts, and export them in packages/contracts/src/index.ts
- [x] T002 [P] Create the three tables of data-model.md in packages/database/src/migrations/0008-create-shop.ts, packages/database/src/migrate.ts and packages/database/src/generated/types.ts
- [x] T003 [P] Write the English texts of the shop, with one sentence for each code of the contract, in apps/web/src/texts/shop.ts
- [x] T004 [P] Draw and add the 17 original pictures in apps/web/public/items/

## Phase 2: Foundational

**Purpose**: Items, prices and ownership that all stories and other modules use.

- [x] T005 [P] Test "The price follows from the rarity" (`test:shop/fr-002`) in apps/api/src/modules/shop/prices.test.ts (`req:shop/fr-002#1`) (tag)
- [x] T006 [P] Test "The starter set belongs to everybody" (`test:shop/fr-012`), "Twelve level items exist without a publication" (`test:shop/fr-019`) in tests/integration/src/shop-platform-items.test.ts, and that size and `bytes` of each picture are those of its file (`req:shop/fr-012#1`, `req:shop/fr-019#1`) (tag)
- [x] T007 [P] Test "Export contains the items, and deletion removes them" (`test:shop/fr-017`) in tests/integration/src/shop-account.test.ts (`req:shop/fr-017#1`) (tag)
- [x] T008 [P] Test "A published item has all its parts" (`test:shop/fr-001`), "A wrong definition is refused with every reason" (`test:shop/fr-014`) in tests/integration/src/shop-definition.test.ts (`req:shop/fr-001#1`, `req:shop/fr-014#1`) (tag)
- [x] T009 [P] Write the prices by rarity and the compensation in apps/api/src/modules/shop/prices.ts (`req:shop/fr-002#1`) (tag)
- [x] T010 [P] Write the 17 shipped documents, with size and `bytes` of their pictures, and `DEFAULT_ITEMS` in apps/api/src/modules/shop/platform-items.ts (`req:shop/fr-012#1`, `req:shop/fr-019#1`) (tag)
- [x] T011 [P] Check and store a definition, and collect all reasons, in apps/api/src/modules/shop/definition.ts (`req:shop/fr-001#1`, `req:shop/fr-014#1`) (tag)
- [x] T012 [P] Decide which items are for sale at an instant, and read items by identifier, in apps/api/src/modules/shop/items.ts (`req:shop/fr-003#1`) (tag)
- [x] T013 [P] Answer `ownsItem` and `ownedItems` with the starter set in apps/api/src/modules/shop/inventory.ts (depends on T010) (`req:shop/fr-013#1`) (tag)
- [x] T014 [P] Export and delete the items with the account in apps/api/src/modules/shop/account-participant.ts (`req:shop/fr-017#1`) (tag)
- [x] T015 Export the module with its prices in apps/api/src/modules/shop/index.ts, create the empty routes in apps/api/src/modules/shop/routes.ts, register both and the participant, and apply the shipped items at the start in apps/api/src/main.ts and apps/api/src/app.ts

**Checkpoint**: Every player owns the starter set, and the profile can use it.

## Phase 3: User Story 1 - Buy an item (P1)

**Goal**: Stitches become an item, once. **Independent test**: buy a common item twice with 1500 stitches and compare balance, ledger and collection.

### Tests

- [ ] T016 [P] [US1] Test "An item that is not for sale cannot be bought" (`test:shop/fr-005`), "Buy an item at the exact end of its time of sale" (`test:shop/fr-005-end`), "A purchase moves stitches and item together" (`test:shop/fr-006`), "Buy a common item with exactly 1500 stitches" (`test:shop/fr-006-exact`), "Buy two different common items at the same time with 1500 stitches" (`test:shop/fr-006-two`), "Guests, blocked players and players with too few stitches are refused" (`test:shop/fr-006-refused`), "A repeated purchase is paid once" (`test:shop/fr-007`), "Repeat a purchase after its time of sale has ended" (`test:shop/fr-007-ended`), "Use the operation of a purchase for another item" (`test:shop/fr-007-conflict`), "Repeat a refused purchase after the missing stitches arrived" (`test:shop/fr-007-again`), "A price that is no longer valid is refused" (`test:shop/fr-008`), "Purchases are switched off, and everything else works" (`test:shop/fr-018`), "Switch purchases off while one is processed" (`test:shop/fr-018-running`) in tests/integration/src/shop-purchase.test.ts (`req:shop/fr-005#1`, `req:shop/fr-006#1`, `req:shop/fr-007#1`, `req:shop/fr-008#1`, `req:shop/fr-018#1`) (tag)
- [x] T017 [P] [US1] Test "Twenty simultaneous purchases give one item and one debit" (`test:shop/sc-001`), "No purchase touches beads" (`test:shop/sc-003`) in tests/integration/src/shop-pressure.test.ts (`req:shop/sc-001#1`, `req:shop/sc-003#1`) (tag)
- [x] T018 [P] [US1] Test "The confirmation shows price and both balances" (`test:shop/fr-015`), "A refused purchase says what the player can do" (`test:shop/fr-015-refused`), "A purchase works with the keyboard alone" (`test:shop/fr-016`), "A purchase works at 320 pixels" (`test:shop/fr-016-mobile`) in tests/e2e/src/shop-purchase.spec.ts, with axe in both themes (`req:shop/fr-015#1`, `req:shop/fr-016#1`) (tag)

### Implementation

- [ ] T019 [US1] Buy an item in one transaction, in the order of plan.md, in apps/api/src/modules/shop/purchase.ts (`req:shop/fr-005#1`, `req:shop/fr-006#1`, `req:shop/fr-007#1`, `req:shop/fr-008#1`, `req:shop/fr-018#1`) (tag)
- [x] T020 [US1] Answer `POST /v1/shop/{itemId}/purchase` with the codes of the contract in apps/api/src/modules/shop/routes.ts (`req:shop/fr-006#1`)
- [x] T021 [US1] Build the confirmation with both balances, one key for each intent and a message for each refusal in apps/web/src/features/shop/purchase-dialog.tsx (`req:shop/fr-015#1`, `req:shop/fr-016#1`) (tag)

**Checkpoint**: A purchase works from the dialog on, with an item that the test prepared.

## Phase 4: User Story 2 - Look around in the shop (P1)

**Goal**: Visitors find what is for sale. **Independent test**: publish items with past, current and future times of sale and compare the page for a guest and a player.

### Tests

- [x] T022 [P] [US2] Test "Only published items within their time are for sale" (`test:shop/fr-003`) in tests/integration/src/shop-list.test.ts, and texts with a translation, without one and with an unknown `locale` (`req:shop/fr-003#1`) (tag)
- [x] T023 [P] [US2] Test "A player filters the shop and sees what they can afford" (`test:shop/fr-004`), "A guest sees prices and the offer to sign in" (`test:shop/fr-004-guest`), "Nothing is for sale" (`test:shop/fr-004-empty`), "A slow shop shows a placeholder" (`test:shop/fr-004-loading`) in tests/e2e/src/shop.spec.ts (`req:shop/fr-004#1`) (tag)

### Implementation

- [x] T024 [US2] Answer `GET /v1/shop` with ownership and missing stitches in apps/api/src/modules/shop/routes.ts (`req:shop/fr-004#1`)
- [x] T025 [US2] Render the shop with its filter, order, states and the notice that purchases are switched off in apps/web/src/features/shop/shop-page.tsx, apps/web/src/features/shop/get-shop.ts and apps/web/src/routes/shop.tsx (`req:shop/fr-004#1`) (tag)

**Checkpoint**: Shop and purchase work together.

## Phase 5: User Story 3 - Receive an item as a reward (P1)

**Goal**: A reward is never lost or doubled. **Independent test**: grant the same item from two sources and repeat both.

### Tests

- [x] T026 [P] [US3] Test "A grant gives the item or 500 stitches" (`test:shop/fr-009`), "Repeat a grant that gave the item" (`test:shop/fr-009-given`), "Repeat a grant that was compensated" (`test:shop/fr-009-compensated`), "Grant an item of the starter set" (`test:shop/fr-009-starter`), "Grant an item that was never accepted" (`test:shop/fr-009-unknown`), "An owned item cannot be bought again" (`test:shop/fr-010`), "Commit a purchase before a simultaneous grant of the same item" (`test:shop/fr-010-bought`), "Commit a grant before a simultaneous purchase of the same item" (`test:shop/fr-010-granted`) in tests/integration/src/shop-grant.test.ts (`req:shop/fr-009#1`, `req:shop/fr-010#1`) (tag)
- [x] T027 [P] [US3] Test "Balance and collection agree after random sequences" (`test:shop/sc-002`) in tests/integration/src/shop-properties.test.ts (`req:shop/sc-002#1`) (tag)

### Implementation

- [x] T028 [US3] Grant an item or its compensation once for each source in apps/api/src/modules/shop/grant.ts (`req:shop/fr-009#1`, `req:shop/fr-010#1`) (tag)
- [x] T029 [US3] Export `grantItem` in apps/api/src/modules/shop/index.ts for daily-rewards (`req:shop/fr-009#1`)

**Checkpoint**: Daily-rewards and progression can grant items.

## Phase 6: User Story 4 - Look at the own collection (P2)

**Goal**: The collection has a home. **Independent test**: compare the page of a player with a bought item, a reward and the starter set.

### Tests

- [x] T030 [P] [US4] Test "The collection shows day and origin of each item" (`test:shop/fr-011`), "A withdrawn item stays with its owner" (`test:shop/fr-013`) in tests/e2e/src/shop-collection.spec.ts (`req:shop/fr-011#1`, `req:shop/fr-013#1`) (tag)

### Implementation

- [x] T031 [US4] Answer `GET /v1/inventory` in apps/api/src/modules/shop/routes.ts (`req:shop/fr-011#1`)
- [x] T032 [US4] Show the collection by type with its links to the profile in apps/web/src/features/shop/collection.tsx and apps/web/src/routes/shop.tsx (`req:shop/fr-011#1`) (tag)

**Checkpoint**: A player finds every item they own.

## Phase 7: User Story 5 - Publish an item (P2)

**Goal**: The shop grows without a release. **Independent test**: send a valid item, a changed text, a changed rarity and a withdrawal.

### Tests

- [x] T033 [P] [US5] Test "Withdraw an item of the starter set" (`test:shop/fr-012-withdraw`), "Publish the version in force with another text" (`test:shop/fr-014-version`) in tests/integration/src/shop-publication.test.ts, through the requests of content-management. Include a shipped item whose text alone changes and keeps its picture under `items/`, the same path for another item, a withdrawal, and the accepted example of contracts/item-definition.md (`req:shop/fr-012#1`, `req:shop/fr-014#1`)

### Implementation

- [x] T034 [US5] Give the kind `item` with its shipped items to content-management in apps/api/src/modules/shop/index.ts and apps/api/src/main.ts, in place of the own start (`req:shop/fr-014#1`)

**Checkpoint**: A published item can be bought.

## Phase 8: Polish

- [x] T035 [P] Describe the module in docs/architecture/overview.md, and mark what works in docs/roadmap.md
- [ ] T036 Follow specs/015-shop/quickstart.md with a real account
- [ ] T037 Run `pnpm check`, `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace` until each exits 0

## What waits for other features

These requirements stay in the list `Not implemented yet` of the spec, although a part of their code and most of their tests exist. Whoever finishes one sets these tags and takes it out of the list.

| Requirement | Missing | Tags to set |
|---|---|---|
| FR-018 | 023 has to bring `requirePartOpen` with the switch for purchases. Until then, apps/api/src/main.ts passes a stand-in that is always open. The purchase and the page ask it already | `impl` above the call of `requirePartOpen` in apps/api/src/modules/shop/purchase.ts. `fr-018` and `fr-018-running` above the two tests of the last group in tests/integration/src/shop-purchase.test.ts, with the real switch in place of `switchTo`. This also finishes T016 and T019 |

The CMS gets its form for the kind `item` with 023. Until then, items are published with the command `definitions:apply` of the API.

## Dependencies

- Phase 1 and 2 come first. They are also what player-profile needs.
- Stories 1, 2, 3 and 5 need nothing of each other. Stories 1, 2 and 4 share `routes.ts`, and stories 2 and 4 the route of the page. The page of story 2 opens the dialog of story 1.

## Parallel work

- T001, T002, T003 and T004 change different files.
- T028 and T034 are independent of the pages.
- The test files of a story can be written at the same time.

## Smallest useful delivery

Phases 1, 2 and 5: the starter set and the rewards of levels work without anything for sale. Stories 1, 2 and 5 together open the shop.

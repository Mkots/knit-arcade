# Implementation Plan: Shop

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

A module `shop` in the Platform API holds the accepted items, the prices and what each player owns. A purchase is one transaction with a debit in the ledger and a row with a unique key. The same key protects grants of other modules,
which become 500 stitches if the item is owned. The web application renders the shop, the confirmation and the collection.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Hono, Kysely, Zod, React, TanStack Start and Query. No new one

**Storage**: PostgreSQL, schema `platform`. Nothing in Valkey. Pictures are files, either of the web application or in the media of the platform

**Testing**: Vitest with Testcontainers, `fast-check` for SC-002, Playwright with axe

**Target Platform**: Linux server, Chromium in the tests

**Project Type**: Web application with a modular backend

**Performance Goals**: The budgets of platform-quality for the API and for pages of players. The list of the shop is one query for items and one for ownership

**Constraints**: No price in beads. No amount from the content management. Usable at 320 pixels

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web), [backend](../../.specify/memory/stack.md#backend),
[data](../../.specify/memory/stack.md#data), [testing](../../.specify/memory/stack.md#testing).
Accepted: [ADR-0003](../../.specify/memory/adr/0003-render-the-web-application-with-tanstack-start.md),
[ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0009](../../.specify/memory/adr/0009-settle-the-virtual-economy-on-the-server.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0020](../../.specify/memory/adr/0020-expand-the-schema-first-and-migrate-in-a-one-off-container.md).
**Accepted by the owner on 2026-12-27, after this plan was written**:
[ADR-0030](../../.specify/memory/adr/0030-publish-from-the-cms-as-versioned-commands-of-the-platform.md) (definitions),
[ADR-0031](../../.specify/memory/adr/0031-keep-accounts-in-the-platform-api-and-their-sessions-in-a.md) (accounts),
[ADR-0032](../../.specify/memory/adr/0032-record-all-value-in-one-double-entry-ledger-with-two.md) (ledger),
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md) (participants),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md) (`fast-check`),
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md) (texts).

**Scale/Scope**: 3 tables, 3 requests, 1 definition, 1 page with 2 views, 17 items at the start and some hundred later

## Constitution Check

Checked against version 1.0.0, which was in force until 2026-12-27. The module itself needs no amendment. Publishing items needs the content management, which needs amendment 2.0.0. Until then only the 17 items of the platform exist, and the composition root applies them through the same function.

| Principle | Result |
|---|---|
| I. Specification First | Pass. Specification and design precede the code. Edge cases are decided in [edges.md](./edges.md) |
| II. Verification Is Evidence | Pass. All tests belong to suites that the gate already expects. No review by a person has happened |
| III. Modular by Capability | Pass. One module with own tables. The prices are exported from here and copied nowhere |
| IV. Server Authority | Pass. Prices, time of sale and ownership are decided on the backend, in one recorded transaction with a key |
| V. Games Are Independent and Untrusted | Pass. No game can see or buy an item |
| VI. Strict and Explicit TypeScript | Pass. Requests and documents are validated with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. The list is rendered on the server and filtered by links. The purchase needs scripts, and says so without them |

## Design

`createShop({ database, clock, logger, mediaUrl, webOrigin, requireActiveAccount, requirePartOpen, lockWallets, balances, post })` returns the routes, the functions for others, the participant and the kind `item`. The composition root `apps/api/src/main.ts` passes the arguments, so the module imports no other one.

Tables are in [data-model.md](./data-model.md), requests in [contracts/http-api.md](./contracts/http-api.md), the document of an item in [contracts/item-definition.md](./contracts/item-definition.md).

### Prices

`prices.ts` is a file without imports: `ITEM_PRICES = { common: 1500, rare: 5000, epic: 15000 }` and `ITEM_COMPENSATION = 500`. The module exports both. Currency-exchange reads them for its comparison, and the simulation of platform-quality for its
model. The interface gets prices only from answers of the API.

### Purchase

One transaction, in the order of the contract:

1. `requireActiveAccount` locks the account. Only then the clock is read, once for the whole purchase.
2. Look for `owned_item` with this account and operation. Same item and price: answer from the row as a repetition. Otherwise `idempotency_conflict`. Neither the switch nor the time of sale is asked before, **so "Repeat a purchase after its time of sale has ended" gets the first answer, and
   "Use the operation of a purchase for another item" is refused**.
3. `requirePartOpen(tx, "shop")`.
4. Read the item and compare its time of sale with this instant, start included and end excluded. **This decides "Buy an item at the exact end of its time of sale".** The row is not locked. A withdrawal that is committed later counts as later.
5. Compare the price.
6. `lockWallets`. From here on, no grant and no other debit of this player can happen.
7. Look for `owned_item` of this item, or the origin `starter`: `already_owned`.
8. `balances`. If the price is higher, answer with the difference. A balance of exactly the price is enough, **as in "Buy a common item with exactly 1500 stitches"**.
9. `post` with the kind `shop_purchase`, and insert `owned_item`. If its key exists against all locks, roll back and answer `already_owned`.

A refusal is a rollback and leaves no row, **so "Repeat a refused purchase after the missing stitches arrived" is decided again**. The locks put "Buy two different common items at the same time with 1500 stitches" in an order, and the second one finds a balance of 0. The switch is read at step 3, so
**"Switch purchases off while one is processed" completes a purchase that has passed it**.

### Grant

`grantItem(tx, …)` runs in the transaction of its caller, who has locked account and wallet before, as `grantBundle` does. It returns `{ outcome, stitches }`:

1. Look for `item_grant` with this account, source and key. Same item: return its outcome. Another item: throw. **"Repeat a grant that gave the item" and "Repeat a grant that was compensated" end here.**
2. Read the item. Unknown: throw, and the transaction of the caller is rolled back, **which is "Grant an item that was never accepted"**. State and time of sale are not asked.
3. A starter item counts as owned, **as in "Grant an item of the starter set"**. Otherwise insert `owned_item`, on conflict do nothing.
4. Inserted: `granted`. Otherwise `post` 500 stitches with the kind `item_compensation`: `compensated`.
5. Insert `item_grant` with the outcome.

The locks make purchase and grant wait for each other. **"Commit a purchase before a simultaneous grant of the same item"**: the grant waits in the lock of its caller, finds the row at step 3 and compensates. **"Commit a grant before a simultaneous purchase of the same item"**: the purchase waits, finds the row at its step 7 and is
refused without a debit.

### Definitions

The module gives content-management a `DefinitionKind` for `item` with its schema, `applyDefinition` and the 17 `shipped` items. Order of versions, repetition, permission and audit are checked before the call, **which refuses "Publish the version in force with another text"**. `applyDefinition` runs in the open transaction:

1. `select … from item … for update`.
2. A withdrawal sets the state. It is refused for an unknown item and for the starter set, **as in "Withdraw an item of the starter set"**.
3. Otherwise check the document, and compare type, rarity and origin with the row. Only a shipped definition, which has no `actor`, may bring the origin `starter`. A path under `items/` is accepted only for the item that came with it, so an administrator can take over a shipped item and change its text alone. Collect every reason.
4. Insert or update.

Shipped items are applied when the Platform API starts, before it is ready. An account can therefore always get the default items.

### Reading

- `GET /v1/shop`: items for sale at the clock, `requirePartOpen` turned into `open`, and for a player `balances` and the owned identifiers.
- `ownedItems`, `ownsItem` and `itemsById` add the starter set from the table `item`. `itemsById` also returns withdrawn items.
- The constant `DEFAULT_ITEMS` with the identifiers of the default avatar, frame and background is exported for the profile.
- Texts are chosen by the parameter `locale`, with English as the fallback. The address of a picture is complete: `mediaUrl` for `public/cms/…`, `webOrigin` for `items/…`.

### Pages

| Route | Content |
|---|---|
| `/shop` | Title, balance, filter as links (`?type=avatar`), list of items. A guest gets a link to sign in that returns here |
| `/shop?view=collection` | Collection by type. Each item links to `/profile`. A guest is sent to sign in and back |

The confirmation is the `Dialog` of `packages/ui`. It creates the `Idempotency-Key` when it opens and keeps it for repetitions. Its button is disabled while a purchase runs. After the success the balance and the shop are loaded again through TanStack Query, and a notice announces the result with a link to `/profile`. For each code of the contract the catalog has one sentence that
says what the player can do, for example to confirm the new price again. Rarity is a word with a sign, never only a colour.

### Failures and loss of Valkey

- PostgreSQL is down: the shop shows that it is unavailable, with navigation and another try. Nothing can be half bought.
- The connection breaks after the commit: the browser repeats with the same key and gets the first answer.
- Valkey is empty or down: no effect, because the module does not use it.
- The content management is down: no effect on players.

### Transition

There is no shop today. The migration creates three tables. The 17 items follow at the first start of the new release. Their pictures are files of the web application under `apps/web/public/items/`, and a test compares size and `bytes` of each document with its file. The version before works with the new schema.

### Observability

Log lines with constant messages: `item purchased` (`info`: item, price), `item compensated` (`info`: item, source), `item definition refused` (`warn`: item, fields), `grant of an unknown item` (`error`). No nickname. The daily check of the wallet covers the amounts.

## Test Strategy

| Layer | What is observed | Data, time and isolation |
|---|---|---|
| Unit, `apps/api/src/modules/shop/` | Prices, time of sale at both borders | Plain values, clock as an argument |
| Integration, `tests/integration/src/shop-*.test.ts` | Answers of the API, rows of the shop, balance and ledger after real transactions | Own database for each file, accounts created through the participant, stitches posted through the wallet. The clock is an argument |
| Property, `tests/integration/src/shop-properties.test.ts` | The sums of SC-002 after generated sequences | Printed seed, one account for each sequence |
| Browser, `tests/e2e/src/shop.spec.ts` | Shop, confirmation and collection, with keyboard, at 320 pixels, with refusals, axe in both themes | Prepared items and players in the database of the run. A slow answer comes from a stand-in of the Platform API |

For the two simultaneous cases of FR-010 the test keeps the first transaction open on one connection, starts the second one, waits until PostgreSQL reports the waiting lock, and commits. No test waits for a duration.

## Project Structure

### Documentation (this feature)

```text
specs/015-shop/
├── spec.md
├── edges.md
├── scenarios.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/http-api.md
├── contracts/item-definition.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/api/src/modules/shop/
├── index.ts               # Exported functions, prices, identifiers of the starter set, routes
├── routes.ts
├── prices.ts
├── items.ts               # Items for sale, itemsById
├── purchase.ts
├── grant.ts
├── inventory.ts           # ownedItems, ownsItem, collection
├── definition.ts          # applyDefinition for the kind item
├── platform-items.ts      # The 17 shipped documents with fixed identifiers
└── account-participant.ts
packages/contracts/src/shop.ts
packages/database/src/migrations/<next>-create-shop.ts
apps/web/src/features/shop/
├── shop-page.tsx
├── purchase-dialog.tsx
├── collection.tsx
└── get-shop.ts
apps/web/src/texts/shop.ts
apps/web/src/routes/shop.tsx
apps/web/public/items/     # 17 original pictures
tests/integration/src/shop-*.test.ts
tests/e2e/src/shop.spec.ts
```

**Structure Decision**: One module in the Platform API and one feature in the web application, as for every other capability. No new package.

## Complexity Tracking

No violation of the constitution.

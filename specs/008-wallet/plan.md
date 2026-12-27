# Implementation Plan: Wallet

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

> **State**: built, except for the names of games, tournaments and items in the history and the paths of the administrators. [tasks.md](tasks.md) says what is missing.

## Summary

One double-entry ledger in PostgreSQL for beads and stitches. A module of the Platform API offers one function, `post`, through which every other module moves value
inside of its own transaction. A row for each wallet carries the balances and is the lock for everything about one player. On top of it are the starting balance, the bonus,
the refill, the history, corrections, the closing and a daily check.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Hono, Kysely, Zod, TanStack Start and Query. New for tests: `fast-check` 5

**Storage**: PostgreSQL, schema `platform`. Nothing in Valkey

**Testing**: Vitest for units and with Testcontainers for integration, Playwright with axe

**Target Platform**: The Platform API and the web application in production, and current browsers

**Project Type**: Module of the modular monolith, and a page of the web application

**Performance Goals**: The budgets of platform quality apply. A post needs at most six statements in the transaction of its caller

**Constraints**: At most one process of the Platform API. Default isolation `READ COMMITTED`. Memory limit of the API as planned for production

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web),
[backend](../../.specify/memory/stack.md#backend), [data](../../.specify/memory/stack.md#data), [testing](../../.specify/memory/stack.md#testing).
Accepted: [ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0006](../../.specify/memory/adr/0006-use-valkey-only-for-ephemeral-data-that-can-be-rebuilt.md),
[ADR-0009](../../.specify/memory/adr/0009-settle-the-virtual-economy-on-the-server.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0020](../../.specify/memory/adr/0020-expand-the-schema-first-and-migrate-in-a-one-off-container.md).
**Accepted by the owner on 2026-12-27, after this plan was written**:
[ADR-0032](../../.specify/memory/adr/0032-record-all-value-in-one-double-entry-ledger-with-two.md),
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md),
[ADR-0034](../../.specify/memory/adr/0034-use-utc-and-close-seasons-only-when-nothing-is-open.md),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md),
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md).

**Scale/Scope**: About four transactions for each paid session, 100 people playing at the same time, 7 tables, 3 paths, 1 page

## Constitution Check

Checked against version 1.0.0, which was in force until 2026-12-27. Amendment 2.0.0 is not needed for the ledger, the refill and the page. The corrections of
administrators arrive through content management, which needs it.

| Principle | Result |
|---|---|
| I. Specification First | Pass. Every edge case has a result in the specification |
| II. Verification Is Evidence | Pass. Concurrency and constraints are tested on a real PostgreSQL |
| III. Modular by Capability | Pass. The module imports no other module. What it needs is passed in |
| IV. Server Authority | Pass. PostgreSQL alone decides. Each operation is atomic, has a unique key and is recorded |
| V. Games Are Independent and Untrusted | Pass. No game reaches the wallet or learns a balance |
| VI. Strict and Explicit TypeScript | Pass. Requests are checked with Zod, large integers when they leave the database |
| VII. Accessible, Server-Rendered Interfaces | Pass. The page renders on the server, and each section fails alone |

## Design

The tables are in the [data model](data-model.md), the function for other modules in the [ledger contract](contracts/ledger.md), and the paths in the
[HTTP contract](contracts/http-api.md).

### Posting

1. Check the form without the database: kind, sides, currencies, directions, whole amounts, sums of 0. These rules are pure functions over one constant table. An amount of 0
   is refused as an invalid transaction, and the callers skip the call.
2. Lock the wallet of the player with `select … for update`.
3. Look for the key. If it exists with the same content, return the first result. With other content, throw `idempotency_conflict`.
4. Throw `wallet_closed` for a closed wallet, and `insufficient_balance` if the new balance would be below 0. Nothing was written so far.
5. Insert the transaction with the next number of the wallet and `on conflict (key) do nothing`. Without a row, another player's transaction took the key meanwhile: compare as in step 3.
6. Insert the postings with the balance after them, and update the wallet. For an escrow, change its row with a condition that it stays at 0 or more. No row changed means `insufficient_balance`.

Two operations of one player wait for each other in step 2, so the second one sees the balance and the key of the first. The checks and unique keys in the database hold even if this
code is wrong. The function never opens or ends a transaction. If the process stops before the commit, PostgreSQL undoes the operation of the caller together with the posting.

### Order of locks

Account, game session, tournament, tournament entry, wallets in ascending order, escrow, then the rest. `lockWallets` takes several wallets in one statement, ordered by identifier. Only the wallet has a
foreign key to the account. An insert into the ledger therefore never locks an account after a wallet.

An entry changes an escrow while it holds a wallet, and prizes change wallets around an escrow. They cannot meet, because the finalization locks the tournament exclusively and an entry locks it shared.

### Starting balance, bonus, closing, export

The module gives player identity a participant with the members of the [interface](../003-player-identity/data-model.md#accountparticipant):

- `accountCreated`: insert the wallet and post `starting_grant`. A failure undoes the account as well.
- `closeAccount`: lock the wallet, post `account_closure` for each balance above 0, or nothing if both are 0, set `closed_at`, remove the refills, and erase the reasons of corrections.
- `exportAccount`: both balances and all transactions as in the history, read in the transaction of the export and in pages of 1000.

`grantEmailBonus` posts with a key that only has the account. The unique key makes a second confirmation, also at the same time or for another address, return `granted: false`.

### Refill

1. Lock the account with `requireActiveAccount`. The start of a session takes the same lock, so both happen one after the other.
2. If the key of the request has a refill already, return it.
3. Lock the wallet, and only now read the clock. The day is the one in UTC.
4. Refuse if the day has a refill, then if `hasOpenSessions` says yes, then if the balance is 10 or more.
5. Post `100 − balance` and insert the refill of the day.

With 10 beads, a refill that comes before the start of a session is refused because of the balance, and one that comes after it because of the session. `GET /v1/wallet` uses the same function
for its state, without locks. It may therefore be outdated, and the request decides.

### History

The number of a transaction in its wallet is the cursor: the next page has the numbers below the last one. A new transaction has a higher number and cannot move older ones. The number is
given under the lock of the wallet, so no lower one can appear later. A page reads 21 rows to know whether there are more.

Names of games, tournaments and items are read in one call for each page and language from an interface `SubjectNames`, which the composition root fills with functions of the catalog, the tournaments and
the shop. The page passes its language as `locale`. A missing translation falls back to English, and a name that is missing never fails the page.

### Corrections and views of administrators

`adjustBalance` checks amount and reason, posts with the key of the command and writes the person and the reason. It returns a refusal without a change instead of throwing. The administrative API checks the
proof and the permission before, and writes its audit in the same transaction. `transactionsForAdmin` reads the same tables with the technical fields.
It first selects up to 50 transactions and then all their postings, so the two entries of an exchange or a closing never end up on different pages.

### Daily check

At 03:00 UTC, and after a start if the check of the day is missing, the Platform API:

1. opens a read-only transaction with `repeatable read`, so that everything it reads is from one instant,
2. compares each wallet and each escrow with the sum of its postings, and the sums of all postings for each currency with 0, in statements that only return differences,
3. closes it, and stores the report with the day as its key,
4. for a difference, writes a log line with the level `error` and sends one report to the error tracking with side or account identifier, currency and amount.

Transactions that are committed during the check are not in its snapshot, neither in the balance nor in the postings. The check has no function that writes to a wallet. A check that fails or is missing at 04:00 UTC raises the same kind of alarm. It
also removes its reports after 400 days.

### Page

`/wallet` renders on the server with `Cache-Control: private, no-store`. A guest is sent to the sign-in and comes back. The wallet provides its frame with the sections balances and
refill, stitches (loyalty), exchange (currency exchange) and history. Each one has its own query, its own skeleton and its own error with another try. If the balances cannot be read, the section
says so and shows no number.

After a refill the page asks for the wallet and the first page of the history again. It never calculates a balance. An `<output>` announces the result. Amounts have a sign and words, and the color only repeats
them. The words for kinds and reasons are in the catalog of the page.

### Failures

| Failure | Behaviour |
|---|---|
| PostgreSQL is down | 503 `unavailable`. Nothing changed, or the caller asks again with the same key |
| The process stops between two statements | PostgreSQL undoes the whole operation |
| The answer is lost after the commit | The repeated key returns the first result |
| Valkey is empty or down | No effect. This module does not use it |
| A name cannot be read | The entry shows its kind without a name |
| Two operations wait for each other in spite of the order | PostgreSQL ends one of them. It is logged as a defect, and the caller repeats it with the same key |

### Migration and transition

No value exists before it, so nothing is converted. One migration creates the tables, the triggers and the rights, and gives every account that exists already its wallet with the starting balance. It only expands the schema. It takes `update`, `delete` and `truncate` on the ledger from
`knit_api` if this role exists, because the default rights of production include them.

### Observability

- Log line for each refused operation with code, kind and request, without the balance.
- Numbers of the daily report: value in circulation for each currency, which is the negative sum of `issuance`, sink and games, and transactions of each kind.
- Alarms: difference or missing check, `invalid_transaction`, an escrow that would fall below 0, a deadlock.

## Test Strategy

| Layer | What is observed | Data, time and isolation |
|---|---|---|
| Unit, next to the code | Rules of the kinds: valid and invalid shapes, also as properties | No database |
| Integration | Rows, balances and refusals through the exported functions, on PostgreSQL in a container | A database of its own for each file. A set clock. Accounts are created through the participant |
| Integration, concurrency | Results of requests that wait for the same lock | A separate connection holds the lock until all requests wait for it, which `pg_stat_activity` shows. No pauses |
| Integration, properties | SC-001 with `fast-check`: generated operations, 8 at a time, compared with a simple model | A fixed seed in pull requests, and the seed in the message of a failure |
| Integration, crash | A child process ends itself after the posting and before the commit | The test reads the database afterwards and repeats the key |
| End to end | Page, history, refill, keyboard and 320 pixels in both projects, with axe | Each test registers its own player. The history is prepared through the ledger. A failed answer is simulated at the network of the browser |

Each check of the database is also tested on its own with statements that go past the module: a changed row of the ledger, an unbalanced transaction, a negative balance.

The integration tests import the module through an explicit entry of `@knit-arcade/api`, which the simulations of platform quality use as well.

## Project Structure

### Documentation (this feature)

```text
specs/008-wallet/
├── spec.md
├── edges.md
├── scenarios.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── tasks.md
├── checklists/requirements.md
└── contracts/
    ├── ledger.md      # for modules of the Platform API
    └── http-api.md    # for browsers and administrators
```

### Source Code (repository root)

```text
packages/contracts/src/wallet.ts
packages/database/src/migrations/0006-create-ledger.ts
apps/api/src/modules/wallet/
├── index.ts           # the only entrance for other modules
├── kinds.ts           # rules of transactions, pure
├── errors.ts
├── wallets.ts         # lock and read
├── post.ts
├── participant.ts     # created, deleted, exported
├── email-bonus.ts
├── refill.ts
├── history.ts
├── administration.ts
├── check.ts
└── routes.ts
apps/web/src/routes/wallet.tsx
apps/web/src/features/wallet/
tests/integration/src/wallet/
tests/e2e/src/wallet*.spec.ts
```

**Structure Decision**: one module in the existing Platform API and one feature folder in the web application, as the [architecture](../../docs/architecture/overview.md) describes. No new package.

## Complexity Tracking

| Point | Why needed | Simpler alternative rejected because |
|---|---|---|
| A row for the balance of each escrow, as ADR-0032 says | The rule that an escrow never falls below 0 needs something to check and to lock | Computing the sum would rely on every caller holding the right lock |
| Reasons apart from the ledger | A reason may contain personal data and has to be erased, while the ledger never changes | An exception in the trigger would weaken the main guarantee |

# Implementation Plan: Currency Exchange

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

> **State**: built, except for the switch of content management (FR-014). See [tasks.md](tasks.md#what-is-still-missing).

## Summary

A small module of the Platform API that posts one transaction with both currencies through the ledger of the wallet, and a section of the page `/wallet`. A table of its own holds the exchanges of
a day for the limit and for repeated requests.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Hono, Kysely, Zod, TanStack Query. For tests `fast-check`, which the wallet adds

**Storage**: PostgreSQL, schema `platform`, one table. Nothing in Valkey

**Testing**: Vitest for units and with Testcontainers for integration, Playwright with axe

**Target Platform**: The Platform API and the web application in production, and current browsers

**Project Type**: Module of the modular monolith, and a section of a page

**Performance Goals**: The budgets of platform quality apply

**Constraints**: One transaction for each exchange. Default isolation `READ COMMITTED`

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web),
[backend](../../.specify/memory/stack.md#backend), [data](../../.specify/memory/stack.md#data), [testing](../../.specify/memory/stack.md#testing).
Accepted: [ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0009](../../.specify/memory/adr/0009-settle-the-virtual-economy-on-the-server.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0020](../../.specify/memory/adr/0020-expand-the-schema-first-and-migrate-in-a-one-off-container.md).
**Proposed, needs acceptance by the owner before implementation**:
[ADR-0032](../../.specify/memory/adr/0032-record-all-value-in-one-double-entry-ledger-with-two.md),
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md),
[ADR-0034](../../.specify/memory/adr/0034-use-utc-and-close-seasons-only-when-nothing-is-open.md),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md),
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md).

**Scale/Scope**: 1 table, 3 paths, 1 section. A few exchanges for each player and week

## Constitution Check

Checked against version 1.0.0, which is in force. The proposed amendment 2.0.0 is not needed for the exchange itself. Its switch is changed through content management, which needs it.

| Principle | Result |
|---|---|
| I. Specification First | Pass. Every edge case has a result in the specification |
| II. Verification Is Evidence | Pass. Limit and simultaneous requests are tested on a real PostgreSQL |
| III. Modular by Capability | Pass. The module gets the functions of identity, content management, wallet and shop as arguments, and none of them uses it |
| IV. Server Authority | Pass. The browser names what the player saw, and the platform only compares it. One atomic, idempotent and recorded transaction |
| V. Games Are Independent and Untrusted | Pass. No game reaches the exchange |
| VI. Strict and Explicit TypeScript | Pass. Requests are checked with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. A section of a rendered page that fails alone |

## Design

The table is in the [data model](data-model.md), and the paths are in the [HTTP contract](contracts/http-api.md).

### Rules

`rules.ts` has the rate, the step and the daily limit as constants, and pure functions for the beads of an amount, the rest of a day and the largest amount. The simulations of platform quality
use the same file. No request, definition or setting can change a value in it.

### Exchange

The form is checked first, with the step. Then, in one transaction:

1. Lock the account with `requireActiveAccount`. A blocked or deleted account ends here.
2. Look for the key of the request. With another amount refuse as a conflict. With the same one call `post` again with the stored
   amounts and the same key. It moves nothing and returns `balancesAfter` of the first time, which this table does not store. This comes before the switch, the rate and the limit, so a repetition gets its
   result on a later day, with a new rate and while the exchange is off.
3. `requirePartOpen(tx, 'exchange')`.
4. Compare the beads with the rate.
5. Lock the wallet with `lockWallets`, and only now read the clock. The day in UTC follows from it.
6. Add up the stitches of this day. Refuse if the amount is above the rest.
7. `post` with four postings. It refuses if the stitches do not suffice. Then insert the row of the exchange.

All exchanges of a player wait for each other in step 1, and purchases and rewards join them in step 5. The second of two simultaneous exchanges therefore sees the sum with the first one. If anything fails, all of it is undone.

Because only rows of this table count, a correction by an administrator does not change the limit. No function and no path leads in the other direction, and the kind `exchange` of the ledger only allows this one.
The module writes no event, so no quest, achievement, XP or stitches can follow.

### State and preview

Both read the switch, the balances and the sum of the day in one transaction and calculate with the rules. They take no lock and write nothing, so they can be outdated. The prices for the comparison
come from the constant `ITEM_PRICES` of the shop.

### Section of the page

The section `exchange` of `/wallet` has a field for the amount in steps of 100 with buttons for less, more and the largest amount, the preview, the comparison with a link to `/shop`, and the button that leads to the confirmation. It starts
with 100. The preview is asked from the platform 300 ms after the last change, and the button is off until it has arrived. The confirmation is a native `<dialog>` with both amounts, both balances afterwards and
the sentence that an exchange cannot be undone.

The browser creates the key when the dialog opens. A second click cannot send a second request while the first one runs. The result is **unknown** after a lost connection, a time limit, or an answer that says nothing about this key: 401, 403, 429, 500
and 503 `unavailable`. The section then says so, keeps key and amounts, also when the dialog closes, and offers only to repeat the exchange, whatever its state is. The key is given up when an answer arrives that the platform gives after it looked for the
key: a result, or one of `idempotency_conflict`, `part_closed`, `quote_outdated`, `exchange_limit_reached` and `insufficient_balance`. State, wallet and history are read again before the next key is made.
The key lives in the memory of the document, so a look at another page of the arcade keeps it. Loading the page again forgets it, but also reads balances and history from the platform.

After `quote_outdated` the dialog closes, and the section shows a new preview with an explanation. After a success, state, wallet and history are asked again.
An `<output>` announces the preview, the result and a refusal.

For the states `switched_off`, `limit_reached` and `too_few_stitches`, and if the state cannot be read, the section says why and has no button for a new exchange. The first three still show rate and comparison.

### Failures

| Failure | Behaviour |
|---|---|
| PostgreSQL is down | 503 `unavailable`. The section says so, and nothing can be confirmed |
| The process stops during the exchange | PostgreSQL undoes both balances. The repeated key does it once |
| The answer is lost | The section offers only the repetition. The repeated key returns the first result |
| Valkey is empty or down | No effect |

### Migration and transition

No exchange exists today. One migration creates the table and only expands the schema. It comes after those of the accounts and of the ledger. The rate is code: a release with another rate refuses confirmations with the old one, and results of the past stay as they are.

### Observability

A log line for each refusal with its code, without balances. Exchanged stitches for each day are a sum over the ledger, which the metrics of the economy read.

### Deletion and export

The module is a participant as [player identity](../003-player-identity/data-model.md#accountparticipant) defines it. When an account is deleted, it removes the rows. For the export it only refers to the wallet, which has the transactions.

## Test Strategy

| Layer | What is observed | Data, time and isolation |
|---|---|---|
| Unit, next to the code | Rate, step, rest and largest amount for all allowed amounts, and with `fast-check` for others | No database |
| Integration | Both balances, the ledger and refusals through the HTTP paths, on PostgreSQL in a container | A database of its own for each file. A set clock. Stitches come from the ledger with the kind `reward_bundle` |
| Integration, concurrency | Results of requests that wait for the same lock | A separate connection holds the lock until all requests wait. No pauses |
| End to end | Section, dialog, keyboard and 320 pixels in both projects, with axe | Each test registers its own player. A purchase in between goes directly to the API. A failed answer is simulated at the network of the browser. For a lost one, the request reaches the platform and only its answer is dropped |

That an exchange gives no further reward is tested by comparing all rows of XP, grants and events before and after it. That there is no way back is tested by the list of paths of the API and by the ledger, which refuses the opposite direction.

## Project Structure

### Documentation (this feature)

```text
specs/010-currency-exchange/
├── spec.md
├── edges.md
├── scenarios.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── tasks.md
├── checklists/requirements.md
└── contracts/http-api.md
```

### Source Code (repository root)

```text
packages/contracts/src/exchange.ts
packages/database/src/migrations/<next>-create-currency-exchange.ts
apps/api/src/modules/exchange/
├── index.ts
├── rules.ts           # rate, step, limit, pure
├── exchange.ts
├── daily-limit.ts
├── refusals.ts
├── dependencies.ts
├── state.ts           # state and preview
├── participant.ts     # deletion
└── routes.ts
apps/web/src/features/exchange/
tests/integration/src/exchange*.test.ts
tests/e2e/src/exchange.spec.ts
```

**Structure Decision**: a module and a feature folder of its own, although both are small, because rate and limit have another owner than the ledger. The section appears on the page of the wallet.

## Complexity Tracking

No violation of the constitution.

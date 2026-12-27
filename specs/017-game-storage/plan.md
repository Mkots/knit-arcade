# Implementation Plan: Game storage

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

A module `game-storage` in the Platform API with one table and four requests. Each save names the revision it expects and runs in one short transaction under the lock of the account. The list of saved games is a section of the account page.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26, and in the browser for the list

**Primary Dependencies**: Hono, Kysely, Zod, React, TanStack Query. No new library

**Storage**: PostgreSQL, schema `platform`, table `saved_game`. No Valkey

**Testing**: Vitest beside the code and in `tests/integration` with Testcontainers, Playwright in `tests/e2e`

**Target Platform**: The Platform API as one process on Linux. Current browsers

**Project Type**: Module of the backend and one section of a page

**Performance Goals**: The largest document is saved and loaded within 1 second on a development machine. The general goals belong to the feature platform-quality

**Constraints**: The content is not trusted, never understood and never logged

**Stack and decisions**: [backend](../../.specify/memory/stack.md#backend), [data](../../.specify/memory/stack.md#data), [web](../../.specify/memory/stack.md#web), [testing](../../.specify/memory/stack.md#testing).
Accepted: [ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0013](../../.specify/memory/adr/0013-treat-every-game-as-untrusted-by-the-platform.md),
[ADR-0020](../../.specify/memory/adr/0020-expand-the-schema-first-and-migrate-in-a-one-off-container.md).
**Accepted by the owner on 2026-12-27, after this plan was written**:
[ADR-0027](../../.specify/memory/adr/0027-relay-the-traffic-of-games-through-the-page-of-the-platform.md),
[ADR-0031](../../.specify/memory/adr/0031-keep-accounts-in-the-platform-api-and-their-sessions-in-a.md),
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md).

**Scale/Scope**: 10 000 players, three games, 1 table, 4 requests

## Constitution Check

Checked against version 1.0.0, which was in force until 2026-12-27. This feature does not need version 2.0.0.

| Principle | Result |
|---|---|
| I. Specification First | Pass |
| II. Verification Is Evidence | Pass. Existing sources `unit`, `integration` and `e2e` |
| III. Modular by Capability | Pass. One module. Other modules are reached through their functions |
| IV. Server Authority | Pass. PostgreSQL is the only store, and nothing of value depends on a document |
| V. Games Are Independent and Untrusted | Pass. A game reaches this feature only through the page, and the page names the game |
| VI. Strict and Explicit TypeScript | Pass. The request is parsed, and the document is checked and stays `unknown` |
| VII. Accessible, Server-Rendered Interfaces | Pass. The list has headings and real buttons, and it fails without the rest of the page |

Checked again after the design: no change.

## Design

The table and its states are in the [data model](./data-model.md), the requests in the [contract](./contracts/http-api.md).

### Saving

1. The route finds the player by the sign-in session, and reads at most 128 KB.
2. One transaction, `READ COMMITTED`:
   1. `requireActiveAccount` locks the account. It fails for a blocked or deleted one.
   2. `gameTitles` of the catalog gives state and capabilities of the game. An unknown one, a retired one, or one without `storage` ends here.
   3. The bucket for account and game gives a place, or the answer is `rate_limited`. The place is gone whatever follows.
   4. The fields are parsed, and `checkDocument` from `packages/game-protocol` measures the compact form and the depth: `too_large`, `invalid` or valid.
   5. Read the row of `saved_game`. No row counts as revision 0.
   6. If the revision is not the expected one: a repetition if it is one higher with equal format version and content, otherwise a conflict with the current document.
   7. If the stored format version is higher: outdated.
   8. Insert or update the row with the next revision and the instant of the clock. The update names the old revision in its condition, and a wrong count of rows is an unexpected error.

All saves of a player wait for the same lock. This decides the cases "Two saves with the same expected revision at the same instant", "The first two saves of a player at the same instant" and "A save arrives while the account is being deleted".
Step 2.6 comes before 2.7 and decides "A wrong revision together with an older format". Step 2.6 also decides "A repeated save after another device has saved", because the revision is then two higher.

**Lock order**: account, then the row of this table, which belongs to everything else at the end of the [agreed order](../../docs/design/foundations.md#transactions). Nothing of value is touched, and the transaction calls no function that locks a wallet.

### Loading, list and deletion

Loading reads one row without a lock. The list reads all rows of the account with content, and takes titles in the language of the request from the catalog, also for retired games. The deletion locks the account, sets the three columns to null and raises the revision. An open game then gets a
conflict (case "A save after the document was deleted").

### Export and deletion of an account

The module is an `AccountParticipant`. It never refuses a deletion, removes all rows of the account in the transaction of the deletion, and returns the documents for the export. At the creation it does nothing.

### What must not happen

- The module exports no function that returns a document to another module, except for the participant. The architecture check already forbids other ways. This and a test of all values before and after keep FR-010.
- The log of a request has path, status and duration. Neither the body nor a parse error with parts of the content is logged. Unexpected errors go to the error tracking without the request, as the infrastructure defines.

### Failures

| Failure | Behaviour |
|---|---|
| PostgreSQL down | 503 `unavailable`. The game goes on, and the page may repeat the save |
| Process stops in a transaction | Rolled back. The repeated save finds the old or the new revision, and both are handled |
| Valkey empty or down | No effect |
| Restart of the Platform API | Buckets are full again |

### Transition and operation

The migration only adds a table. An earlier release works with it, so it has no `contracts: true`. The feature is on when the module is registered, and a game uses it when the catalog grants `storage`. Metrics in the log: saves by result and duration, without identifiers of accounts.

## Test Strategy

| Layer | Observed | Data, time and isolation |
|---|---|---|
| Unit | Size at 65 536 and 65 537 bytes with characters of 1 to 4 bytes, 32 and 33 levels, other types, the bucket | Generated documents. The clock is an argument |
| Integration | Answers of the API and rows in PostgreSQL. Simultaneous requests over several connections | A new account for each test, so that tests do not meet. Clock of the module set by the test |
| End to end | List, empty list, confirmation, deletion, keyboard, phone | Accounts and documents created through the API |

Simultaneous saves are repeated 20 times with a barrier before the transaction, so that the result does not depend on luck. The privacy test saves a document with a unique word and searches the output of the API process, a public profile and the answers for administrators for it.
The integration tests with an account need the features player-identity and game-catalog, or the stand-ins that [tasks.md](./tasks.md) names.

## Project Structure

### Documentation (this feature)

```text
specs/017-game-storage/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/http-api.md
├── edges.md
├── scenarios.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/game-protocol/src/saved-document.ts      # Rules, shared with the demo mode
packages/contracts/src/game-storage.ts            # Schemas of the list and of the answer to a save
packages/database/src/migrations/<next>-create-saved-game.ts
apps/api/src/modules/game-storage/                # routes.ts, save.ts, load.ts, list.ts, delete.ts, save-rate.ts, account-participant.ts
apps/web/src/features/saved-games/saved-games-section.tsx
apps/web/src/features/account/sections.ts # Of 003: one line for this section
tests/integration/src/                            # game-storage.test.ts, game-storage-concurrency.test.ts, game-storage-privacy.test.ts
tests/e2e/src/saved-games.spec.ts
```

**Structure Decision**: One module of the monolith. `api` gets the right to import `game-protocol`, which has no dependency on windows or frameworks.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | | |

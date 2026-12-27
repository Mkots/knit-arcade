# Implementation Plan: Tournaments

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

A module `tournaments` in the Platform API. It accepts definitions, sells entries into an account of the ledger, and guards the start of attempts. A settlement adds the
performance of an attempt. A loop closes tournaments when nothing is open, and one transaction writes places and prizes. XP and stitches follow from its event.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Hono, Kysely, Zod, iovalkey, TanStack Start and Query. Nothing new, except `fast-check` in tests, which is proposed with ADR-0036

**Storage**: PostgreSQL for everything that counts. Valkey for a copy of the standings that lives 3 seconds

**Testing**: Vitest, Testcontainers, Playwright with axe

**Target Platform**: The Platform API and the web application on the production server

**Project Type**: One module of the modular monolith and one feature of the web application

**Performance Goals**: 1000 participants with 10 000 attempts finalized within 30 seconds. Standings at most 5 seconds old

**Constraints**: One Platform API process, 512 MB. No lock of a tournament or entry inside of a settlement

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web),
[backend](../../.specify/memory/stack.md#backend), [data](../../.specify/memory/stack.md#data), [testing](../../.specify/memory/stack.md#testing).
Accepted: [ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0006](../../.specify/memory/adr/0006-use-valkey-only-for-ephemeral-data-that-can-be-rebuilt.md),
[ADR-0009](../../.specify/memory/adr/0009-settle-the-virtual-economy-on-the-server.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md).
**Proposed, needs acceptance by the owner before implementation**:
[ADR-0028](../../.specify/memory/adr/0028-authorize-game-sessions-with-signed-tickets-and-settle-them.md),
[ADR-0030](../../.specify/memory/adr/0030-publish-from-the-cms-as-versioned-commands-of-the-platform.md),
[ADR-0031](../../.specify/memory/adr/0031-keep-accounts-in-the-platform-api-and-their-sessions-in-a.md),
[ADR-0032](../../.specify/memory/adr/0032-record-all-value-in-one-double-entry-ledger-with-two.md),
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md),
[ADR-0034](../../.specify/memory/adr/0034-use-utc-and-close-seasons-only-when-nothing-is-open.md),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md),
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md).

**Scale/Scope**: A few tournaments at a time, up to 1000 participants each, 3 requests, 2 pages, 5 tables

## Constitution Check

Checked against version 1.0.0, which is in force, and against the proposed version 2.0.0.

| Principle | Result |
|---|---|
| I. Specification First | Pass. Edge cases are decided in the specification |
| II. Verification Is Evidence | Pass. Nothing was run yet, and the documents say so |
| III. Modular by Capability | Pass. One module, called through its functions. The results it adds come from the Game Server, which needs the proposed amendment 2.0.0 |
| IV. Server Authority | Pass. PostgreSQL alone decides. Every movement has a unique key and commits with its cause |
| V. Games Are Independent and Untrusted | Pass. No game knows a tournament. Performance comes from the settlement only |
| VI. Strict and Explicit TypeScript | Pass. Definitions, requests and the copy in Valkey are parsed with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. Both pages render on the server, and the entry works with a keyboard and at 320 pixels |

The gates were checked again after the design, with the same result.

## Design

### Dependencies

| From | Used |
|---|---|
| 003 | `requireActiveAccount`, `lockAccount`, `publicAccounts`, the interface `AccountParticipant` for the export |
| 004 | `publicPlayers` |
| 005 | `publishedGames`, `gameTitles` |
| 007 | The interfaces `SessionStartGuard` and `SettlementParticipant`, `settledSessionCount`, `hasOpenSessions`, the outbox |
| 008 | `post`, `balances`, `lockWallets` |
| 023 | The interfaces `DefinitionKind` and `AdminOperations`, `requirePartOpen` |
| 026 | An interface that asks for tournaments without a final state |

`lockAccount` returns `active`, `blocked` or `closed` (deleted), as in the [data model of 003](../003-player-identity/data-model.md#functions-for-other-modules). `post` accepts a blocked account, and throws `wallet_closed`
for a closed one, as in the [ledger of 008](../008-wallet/contracts/ledger.md).

The module exports:

| Function | For |
|---|---|
| `tournamentDefinition`, an entry of `DefinitionKind` | 023, for the kind `tournament` |
| `cancelTournament(tx, { tournamentId, reason, actor })` | 023, for the command. Returns the state and the number of returned entries, or a refusal |
| `sessionStartGuard`, `settlementParticipant` | 007, passed by the composition root |
| `accountParticipant` | 003 |
| `hasOpenTournaments(tx, { endedUntil })` | 026. True while a tournament with `ends_at ≤ endedUntil` is neither finalized nor cancelled |
| `openTournaments(tx, tournamentIds)` | 024, for the targets of banners. Those of the given ones that are scheduled or running |
| `tournamentNames(tx, tournamentIds)` | 008, for the history of the wallet. Also names of ended and cancelled ones. An unknown identifier is missing in the answer |

The lobby and the page of a game use `GET /v1/tournaments` and no function.

### Tables and interfaces

[data-model.md](./data-model.md) has tables, states, keys, the definition and the event. [contracts/http-api.md](./contracts/http-api.md) has the requests of the browser.

### Accepting a definition

1. The schema has checked the document and named every broken rule of it. `023-content-management` has checked version and rights. Now the games are looked up.
2. Lock the tournament with `for update`, or insert it.
3. If the window is new or changed, its start must be later than now. This refuses "Publish at 09:00 a daily tournament that began at 00:00 of the same day".
4. If an entry exists, only `name`, `description` and `picture` may differ. An entry holds the tournament `for share`, so "The first entry and a change of the end arrive at the same time" ends
   in one of its two orders.
5. Replace the row and its games.

### Entry

One transaction, in the lock order account, tournament, entry, wallet:

1. `requireActiveAccount`.
2. Look for an entry of this account in this tournament. If it exists, answer with it. A key that was used for something else is a conflict.
3. `requirePartOpen(tx, "tournament_entries")`. This refuses "Enter while an administrator has switched entries off". The start of an attempt does not ask for this part.
4. Lock the tournament `for share`. It must be `open`, and now must be in the window. This decides "Enter at the exact instant of the end". The clock is read after the lock.
5. `settledSessionCount` must be at least 5.
6. The confirmed price must be the entry in force. This refuses "Confirm an entry of 50 after the price was changed to 100".
7. Insert the entry, then `post` the kind `tournament_entry`.

Two tabs wait for each other at the account, so the second one finds the entry in step 2 ("Confirm the same entry in two tabs at the same time"). The unique key backs this up.

### Attempts

`SessionStartGuard` of `007-game-sessions` runs in the transaction of the start, before the charge, in two parts:

- `hold(tx, { accountId, tournamentId, gameId })` runs before the global lock for starts. It looks for the entry first, and refuses with `not_entered` without any lock. Then it locks the
  tournament `for share`, reads the stored state, the window and the games, and refuses with `not_running` if the state is not `open`, or with `game_not_included`.
- `check(held, chargedAt)` runs after the global lock, without a lock or a query. It requires `starts_at ≤ chargedAt < ends_at` and otherwise refuses with `not_running`.

So a start that waits for a finalization never holds the global lock, and other players can start meanwhile. The guard gives a reason and never charges.

- "Buy an extra attempt one second after the end" is an ordinary start for a tournament, so `check` refuses it.
- "Start an attempt in the instant in which the closing begins": the closing takes the lock `for update`. A start that holds the lock commits first, and the closing
  then sees its session. A start that comes later finds the state `closing`.

`SettlementParticipant` adds a row to `tournament_attempt`, unless the tournament is `cancelled`. It takes no lock except for those of the foreign keys.
It returns `{ tournamentId, performance }` for `effects.tournament`, or null for a cancelled one. A refund never
calls it, so "Settle 300, refund the second attempt, settle 400" gives 700 with 2 attempts.

### Standings

A pure function orders sums of attempts, as in the [data model](./data-model.md#order-of-places). The live standings use the same function as the finalization.

1. Read the copy from Valkey. If it is there and valid, use it.
2. Otherwise sum the attempts in PostgreSQL, remove accounts that `publicAccounts` does not return, which is asked in groups of 100, order them, and store the copy for 3 seconds. Requests at the same time wait for one
   computation.
3. Take the first 100 with `publicPlayers`, and the place of the player who asks.

If Valkey is empty, slow (100 milliseconds) or down, step 2 answers without it. Nothing else reads the copy. The page asks again every 10 seconds while it is visible.

### Closing

A loop in the API process runs every 5 seconds and at the start. It never overlaps with itself.

1. For each `open` tournament with `ends_at ≤ now`: lock it `for update`, set `closing`, commit.
2. For each `closing` tournament: ask `hasOpenSessions(tx, { tournamentId })` in a transaction of its own that holds no other lock. `chargedBefore` is not needed, because step 1 already
   waited for starts that were being committed. The final transaction and cancelling never call this function. If yes, look again in the next run. No new session can appear after step 1. This gives "An attempt charged one second
   before the end is settled 14 minutes later".
3. For each other one, run the final transaction.

The final transaction:

1. Read the accounts of all entries, which cannot change any more. Lock them with `lockAccount` in the order of their identifiers.
2. Lock the tournament `for update`. If it is final, stop.
3. Sum the attempts of the active accounts and order them. With 3 or more ranked participants, finalize. Otherwise cancel with `too_few_participants`.
   "One of three ranked participants is blocked at the finalization" ends here.
4. **Finalize**: divide the pool, insert the results, lock the wallets of the first three with `lockWallets`, `post` each prize in the order of the account identifiers, write `tournament.finalized`, set `finalized`.
5. **Cancel**: lock the wallets of all participants whose account is not `closed` with `lockWallets`, then `post` one `tournament_refund` for each entry, or `escrow_forfeit` if the account is `closed`, in the order of the account identifiers. Set `cancelled`.

If the process stops, PostgreSQL rolls everything back, and the first run after the start does it completely ("The platform stops between the first and the second prize").

The prizes are `second = floor(pool × 30 / 100)`, `third = floor(pool × 20 / 100)` and `first = pool − second − third`.

### Cancelling

`cancelTournament` runs in the transaction of the command, together with its audit:

1. Set a savepoint. Read the accounts of all entries and lock them with `lockAccount` in the order of their identifiers.
2. Lock the tournament `for update`. If it is finalized or cancelled, refuse with `tournament_is_over`.
3. Read the entries again. If there is a new one, go back to the savepoint and start again, at most 5 times. Then throw. The whole transaction is undone,
   also the key of the command, and the answer is 503 `unavailable`. A repetition starts anew.
4. Return the entries as in step 5 of the final transaction, with the reason `administrator`, and set `cancelled`.

- "An administrator cancels while the finalization runs": both lock the same accounts and the tournament. The second one finds a final state and does nothing.
- "A participant deletes the account and the tournament is cancelled": `lockAccount` returns `closed`, and the entry goes to the sink.
- Open sessions are not touched. They are settled as usual, without a row for an attempt.
- The reason of the administrator is only in the audit. The page says that the arcade cancelled the tournament.
- With many entries the command can take longer than the 5 seconds of the CMS, which then repeats it with the same key and gets the first result.

### Locks

| Operation | Order |
|---|---|
| Entry | Account, tournament (shared), entry, wallet |
| Start of an attempt | Account, tournament (shared, `hold`), global lock for starts, new session, wallet |
| Settlement | Account, session, wallet, then a new row for the attempt |
| Definition, begin of the closing | Tournament only |
| Final transaction, cancelling | Accounts by identifier, tournament, wallets by identifier |

A settlement of a participant and the final transaction both begin with the account, so neither waits for the other while it holds a wallet. A deadlock that happens nevertheless is
repeated by the loop, or by the caller with the same key.

### Pages

| Route | Content |
|---|---|
| `/tournaments` | Running, closing, scheduled and ended ones, one request for each state. Closing ones are a section of their own that is left out if it is empty. Each section fails alone |
| `/tournaments/{id}` | State, games, window with countdown, entry, pool, prizes, rules, standings, own entry, attempts and score |

- The entry opens a dialog of `025-app-shell` with price, balance afterwards and the rules. Only its button sends the request, with one key for each opened dialog.
- The start of an attempt uses the launch panel of `005-game-catalog`, which gets the `tournamentId` only on this page and is only shown for games with `offered: true`. The play page belongs to `006-game-integration`.
- A guest gets a link to the sign-in that returns to this page.
- The standings are a table with the own row marked by text and not only by color. The countdown is not announced each second.
- Placeholder, empty section and failure come from `025-app-shell`. A lost answer to an entry shows that the result is not known and offers to try again with the same key.

**Search engines and cache.** Both routes use `describe-page.ts` of `024-lobby-content` for title, description, canonical address and shared links. The description is built from games, entry and window. The list,
and the page of a scheduled or running tournament, may be listed. A closing, finalized or cancelled one says from its loader that it must not be listed. The canonical address has no parameters. Neither route is
marked as shareable, so the web server answers with `private, no-store`: countdown and standings would be old after a minute.

### Export and deletion

`accountParticipant` adds the rows of the account to the export. For a deletion it changes nothing and never refuses, because an open session is already refused by `007-game-sessions`. `publicPlayers` does not return
a closed account, and the page writes "Former player".

### Failures and observability

| Failure | Behaviour |
|---|---|
| PostgreSQL is down | 503. The loop tries again in 5 seconds. Entries and attempts are not accepted |
| Valkey is empty or down | Standings are computed from PostgreSQL |
| CMS is down | Nothing changes for players. No tournament can be published or cancelled |
| A paid session does not end | The tournament stays in `closing`. An error is logged 30 minutes after the end, and every 30 minutes after that |

Logs: `tournament_closing`, `tournament_finalized` and `tournament_cancelled` as `info` with identifier, participants, pool and duration. `tournament_close_failed` as `warn`,
`tournament_close_overdue` as `error`. None contains an account.

### Transition

There is no tournament today, so no data is moved. The migration only adds tables. An older release ignores them. A rollback while a tournament runs stops entries and the closing until the
newer release returns, and loses nothing.

## Test Strategy

| Layer | Observed | Data and time |
|---|---|---|
| Unit, next to the code | Validation of definitions, windows, order, sums, prizes. Properties with `fast-check`: prizes add up to the pool, places do not depend on the order of the attempts | Plain values, the clock is an argument, the seed is printed |
| Integration | Tables, ledger, events, answers over HTTP, races with two connections, loss of Valkey | One schema for each file in Testcontainers. Accounts and sessions through the functions of their modules. The clock is set, and the loop is called as a function |
| End-to-end | What a guest and a player see and can operate, with axe | A started platform with seeded tournaments that lie around the present time. Projects `desktop` and `phone` |

Races are forced: the test holds the lock in one connection, starts the other operation, waits until PostgreSQL reports it as waiting, and then lets go. No test sleeps. The interrupted
finalization uses a `post` that fails after the first prize, and then a new instance of the module. The large tournament is generated in SQL.

## Project Structure

### Documentation (this feature)

```text
specs/021-tournaments/
├── spec.md
├── checklists/requirements.md
├── edges.md
├── scenarios.md
├── plan.md
├── research.md
├── data-model.md
├── contracts/http-api.md
├── quickstart.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/api/src/main.ts                       # composition root
apps/api/src/modules/tournaments/
├── index.ts                               # what other modules may use
├── routes.ts
├── definition.ts                          # pure: validation and windows
├── accept-definition.ts
├── state.ts                               # pure: state from the clock
├── enter.ts
├── attempts.ts                            # guard and settlement participant
├── ranking.ts                             # pure: scores and order
├── standings.ts
├── prizes.ts                              # pure
├── closing.ts                             # loop and begin of the closing
├── finalize.ts                            # final transaction
├── return-entries.ts
├── cancel.ts
├── read-list.ts                           # list, and the summary of both
├── read-page.ts
├── lookups.ts                             # answers for other modules
├── tables.ts                              # rows and locks
├── export.ts
└── *.test.ts
packages/contracts/src/tournaments.ts
packages/database/src/migrations/0014-create-tournaments.ts
apps/web/src/routes/tournaments.index.tsx
apps/web/src/routes/tournaments.$tournamentId.tsx
apps/web/src/features/tournaments/
tests/integration/src/tournaments-*.test.ts
tests/e2e/src/tournaments.spec.ts
```

**Structure Decision**: One capability is one module of the API, as in the [architecture](../../docs/architecture/overview.md#a-module-of-the-backend). Pure rules are in files of their own, so that the
simulations of `028-platform-quality` can import them.

## Complexity Tracking

No violation of the constitution in force that this feature causes by itself. It waits for the amendment 2.0.0 because `007-game-sessions` gets results from the Game Server.

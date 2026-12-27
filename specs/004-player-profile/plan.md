# Implementation Plan: Player Profile

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

A module `player-profile` in the Platform API stores the appearance of each player, counts settled sessions for each game, and keeps the places in tournaments. It joins them with nickname, level and
achievements of other modules into one public answer. The web application renders the public page and the editor.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Hono, Kysely, Zod, React, TanStack Start and Query. No new one

**Storage**: PostgreSQL, schema `platform`. Nothing in Valkey

**Testing**: Vitest with Testcontainers, Playwright with axe. `fast-check` for SC-003

**Target Platform**: Linux server, Chromium in the tests

**Project Type**: Web application with a modular backend

**Performance Goals**: The budgets of platform-quality for reads of the API and for pages of players. At most 10 queries for a public profile

**Constraints**: No private data in an answer. No cache. Usable at 320 pixels

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web), [backend](../../.specify/memory/stack.md#backend),
[data](../../.specify/memory/stack.md#data), [testing](../../.specify/memory/stack.md#testing).
Accepted: [ADR-0003](../../.specify/memory/adr/0003-render-the-web-application-with-tanstack-start.md),
[ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0020](../../.specify/memory/adr/0020-expand-the-schema-first-and-migrate-in-a-one-off-container.md).
**Accepted by the owner on 2026-12-27, after this plan was written**:
[ADR-0031](../../.specify/memory/adr/0031-keep-accounts-in-the-platform-api-and-their-sessions-in-a.md) (accounts),
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md) (participants and outbox),
[ADR-0034](../../.specify/memory/adr/0034-use-utc-and-close-seasons-only-when-nothing-is-open.md) (days and seasons),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md) (`fast-check`),
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md) (texts).

**Scale/Scope**: 4 tables, 3 requests, 2 pages, 2 consumers of events, 1 command

## Constitution Check

Checked against version 1.0.0, which was in force until 2026-12-27. Nothing here needs amendment 2.0.0.

| Principle | Result |
|---|---|
| I. Specification First | Pass. Specification and design precede the code. Edge cases are decided in [edges.md](./edges.md) |
| II. Verification Is Evidence | Pass. All tests belong to suites that the gate already expects. No review by a person has happened |
| III. Modular by Capability | Pass. One module with own tables. It uses only exported functions, and gets them as arguments |
| IV. Server Authority | Pass. Ownership is checked on the backend. The statistics grant nothing |
| V. Games Are Independent and Untrusted | Pass. No contact with a game. Numbers come from settled sessions only |
| VI. Strict and Explicit TypeScript | Pass. Requests and events are validated with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. The public page is complete without scripts. Parts fail alone |

## Design

Tables are in [data-model.md](./data-model.md), requests in [contracts/http-api.md](./contracts/http-api.md).

### Creating and removing

`createPlayerProfile({ database, clock, logger, … })` gets every function of another module as an argument from `apps/api/src/main.ts`, so the module imports no other one.

The module implements `AccountParticipant`. `accountCreated` inserts `player_profile` with the default starter items, whose fixed identifiers are the constant `DEFAULT_ITEMS` of the shop. `closeAccount`
deletes this row, and the cascade does the rest. `exportAccount` reads the three visible tables.

### Reading a public profile

1. A nickname that does not match the form of a nickname is answered as unknown, without a query.
2. `publicAccounts(tx, { nickname })` returns the account or nothing. It leaves out blocked and deleted ones at this instant, so a block of one hour ends by itself. **Produces the results of "Open the profile of WoollyFox0042 as
   woollyfox0042" and "Open a profile during a block of one hour and after its end".**
3. The other parts are read at the same time, each with its own connection and at most 2 seconds: appearance with `itemsById`, `runningSeason(now)` for identifier and name of the season with `levelOf` for it, statistics with `gameTitles`, history, and `highestTiers`. A failure is logged and makes this part `unavailable`.
   If the appearance fails, neutral pictures take its place.
4. Texts are chosen by the parameter `locale`, with English as the fallback. The answer is built field by field from the schema of the contract, never by copying a row. An unknown field cannot get into it.

`levelOf` is asked for the season of the current instant. In the first minute of a season it finds no XP and returns 1, **as in "Open a profile in the first minute of a new season"**. A game that is not offered keeps its title from `gameTitles`, **as in
"Show the statistics of a retired game"**.

### Storing an appearance

One transaction: `requireActiveAccount` locks the account, `itemsById` and `ownsItem` check each place, one `update` sets all three columns. The checks run before the update, so **"Equip an avatar in the place of the frame" and "Save an owned
avatar together with a frame that is not owned" change nothing**. The lock puts two requests in an order, and each writes the whole row, **which gives the result of "Save two different appearances at the same time"**. A deletion takes the same lock, so
the row is changed before it or the request is refused.

### Counting sessions

The consumer of `game_session.settled` works in the transaction of the outbox that also records the consumption:

1. `select … from player_profile … for key share`. No row means that the account is deleted: the event is done. **This is "Report a settlement after the account was deleted".**
2. Insert into `player_counted_session`, on conflict do nothing. Nothing inserted: done. **This is "Report the same settlement three times".**
3. Insert or update `player_game_statistics`: `sessions + 1`, and the greatest score and performance. The order of events does not matter. A score of 0 creates the row, **as in "Settle a session with score 0"**.

### Rebuilding

The command `statistics:rebuild` takes one account at a time, in a transaction of its own:

1. `select … from player_profile … for update`. This waits for a running consumer of this player and holds back the next one.
2. Delete `player_counted_session` and `player_game_statistics` of the account.
3. Read `settledSessions(tx, { accountId, after })` page by page, ordered by charge and identifier. A row is a `SettledSession` of game-sessions, with identifier, game, score and performance. Insert the identifiers and the calculated rows.

Readers see the old rows until the commit. A session that is settled during the rebuild is either read by step 3, and its event finds the identifier later, or it is not read, and its event counts it. **"Settle a session while the statistics are rebuilt"
therefore counts once in both orders.** The command can be stopped and repeated.

### History of tournaments

The consumer of `tournament.finalized` takes the event as one delivery, without `accountsOf`, because it locks no wallet. It inserts one row for each entry of `ranked` whose `player_profile` exists, in one statement for 1000 of them, on conflict do nothing. This is one transaction also for the largest tournament, which keeps the limit of 10 seconds. The payload has only ranked participants with their place, **so "Enter a
tournament without a valid attempt" creates no row**. A profile reads at most 50 rows, ordered by `ended_at` and identifier, and takes one page of 10. **"Finish a 51st tournament" follows from this limit, and "Finish a tournament at 00:00 UTC on 27 December"
from the day of `ended_at` minus one millisecond.**

### Lists of players

`publicPlayers` runs one query on `player_profile`, `publicAccounts` for the same identifiers and `itemsById` for the distinct items: three queries for up to 100 players.

### Pages

| Route | Content |
|---|---|
| `/players/$nickname` | Public profile. Rendered on the server. `?page=2` for the history. `robots: noindex` in the head and as header. Status 404 with the neutral page |
| `/profile` | Editor: preview and three groups of native radio buttons with picture and name. A guest gets the explanation with links to `/sign-in?to=/profile` and `/register?to=/profile`, rendered on the server with status 200, and no request for a profile is made. Link to the public page and to the collection in the shop |

`PlayerBadge` shows avatar, frame and nickname with a link. Rankings and tournaments use it. Pictures have fixed sizes, and a failed one is replaced by a neutral drawing, **so nothing moves in "Load a profile whose avatar picture is missing"**. Loading, empty and failed parts use `Section` of app-shell. The editor
owns only the unsaved selection as local state. TanStack Query owns the rest.

### Failures and loss of Valkey

- PostgreSQL is down: the web application shows that the profile is unavailable, with navigation and another try.
- Valkey is empty or down: no effect, because the module does not use it.
- A consumer fails: the outbox repeats it. Statistics are late and never wrong.

### Transition

The migration adds the tables, and gives every open account the default items. The version before works with the new schema. No release with accounts
exists yet, so none can appear between the migration and the start of the new version.

### Observability

Log lines with constant messages: `profile part unavailable` (`warn`, part and request), `appearance stored` (`info`), `statistics rebuilt` (`info`, number of accounts and sessions). No nickname and no identifier of an account together with a request of a visitor. The age of the
oldest waiting event is watched by game-sessions.

## Test Strategy

| Layer | What is observed | Data, time and isolation |
|---|---|---|
| Integration, `tests/integration/src/player-profile-*.test.ts` | Answers of the API and rows after real transactions, with the day of a tournament and the order of games, two connections for concurrency | Own database for each file, accounts created through the participant, events written to the outbox and delivered by calling the loop once. The clock is an argument |
| Property, in the same files | Statistics equal a direct count (SC-003) | Generated sessions with a printed seed |
| Browser, `tests/e2e/src/player-profile.spec.ts` | Public page and editor with keyboard, at 320 pixels, with failures, axe in both themes | Prepared players in the database of the run. Failed and slow parts come from a stand-in of the Platform API that answers the contract |

For "Settle a session while the statistics are rebuilt" the test holds the rebuild open after step 3 with a second connection, delivers the event, waits until PostgreSQL reports the waiting lock, and commits. No test waits for a duration.

## Project Structure

### Documentation (this feature)

```text
specs/004-player-profile/
├── spec.md
├── edges.md
├── scenarios.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/http-api.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/api/src/modules/player-profile/
├── index.ts               # Exported functions and the routes
├── routes.ts
├── public-profile.ts      # Joins the parts
├── appearance.ts
├── statistics.ts          # Consumer and rebuild
├── tournament-history.ts  # Consumer and pages
├── public-players.ts
└── account-participant.ts
apps/api/src/rebuild-statistics.ts   # Entry of the command
packages/contracts/src/player-profile.ts
packages/database/src/migrations/<next>-create-player-profile.ts
apps/web/src/features/player-profile/
├── public-profile.tsx
├── appearance-editor.tsx
├── guest-profile.tsx
├── player-badge.tsx
├── item-picture.tsx
└── get-profile.ts
apps/web/src/texts/player-profile.ts
apps/web/src/routes/players.$nickname.tsx
apps/web/src/routes/profile.tsx
tests/integration/src/player-profile-*.test.ts
tests/e2e/src/player-profile.spec.ts
```

**Structure Decision**: One module in the Platform API and one feature in the web application, as for every other capability. No new package.

## Complexity Tracking

No violation of the constitution.

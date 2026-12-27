# Implementation Plan: Seasons

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

> **State**: built.

## Summary

A module `seasons` in the Platform API. The season of an instant is a pure function, so a new season needs no switch. A loop looks for seasons that ended, waits until nothing
of them is open, and writes the results of all players in one transaction. Definitions of the CMS give a season its name, theme and level track. The multiplier follows from the result of the season before.

The work has two stages, because 011-progression and 021-tournaments need the seasons, and the closing needs both of them:

- **Stage A**: `seasonOf`, all tables, definitions, the multiplier, and the page. While no season is finalized, every multiplier is 1000. It depends on neither of them.
- **Stage B**: the closing that writes the results, the alarm, and the deletion of accounts. It is developed against its own interfaces and put together when 007, 011, 016 and 021 exist.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Hono, Kysely, Zod, React with TanStack Start, Router and Query. No new dependency in production. `fast-check` in tests, as ADR-0036 decides

**Storage**: PostgreSQL, schema `platform`. Nothing in Valkey

**Testing**: Vitest for unit and integration with Testcontainers, Playwright with axe in the projects `desktop` and `phone`

**Target Platform**: The existing container of the API and of the web application

**Project Type**: A module of the modular monolith and a page

**Performance Goals**: 10 000 results within 60 seconds. `loyaltyMultiplier` needs at most 2 statements by primary key

**Constraints**: No pause for players during the closing. One process of the API, but a second one must do no harm. Integers only

**Scale/Scope**: 12 seasons a year, up to 10 000 results each

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web),
[backend](../../.specify/memory/stack.md#backend), [data](../../.specify/memory/stack.md#data), [testing](../../.specify/memory/stack.md#testing),
[production](../../.specify/memory/stack.md#production).
Accepted: [ADR-0003](../../.specify/memory/adr/0003-render-the-web-application-with-tanstack-start.md),
[ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0022](../../.specify/memory/adr/0022-track-errors-with-rustrak.md).
**Accepted by the owner on 2026-12-27, after this plan was written**:
[ADR-0030](../../.specify/memory/adr/0030-publish-from-the-cms-as-versioned-commands-of-the-platform.md),
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md),
[ADR-0034](../../.specify/memory/adr/0034-use-utc-and-close-seasons-only-when-nothing-is-open.md),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md),
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md)

## Constitution Check

Checked against version 1.0.0, which was in force until 2026-12-27. The module itself needs nothing of amendment 2.0.0. Definitions only arrive when 023-content-management exists, which needs it. Until then every
season uses the defaults.

| Principle | Result | How |
|---|---|---|
| I. Specification First | passes | Each requirement has an ID, a task for code and one for a test |
| II. Verification Is Evidence | passes | The closing is tested with a real PostgreSQL, with interruptions and with 10 000 players. No report exists yet |
| III. Modular by Capability | passes | One module. It defines the interfaces that it needs, and the composition root passes the implementations. There is no circular import |
| IV. Server Authority | passes | Results and multipliers are only in PostgreSQL, written once in one transaction |
| V. Games Are Independent and Untrusted | passes | No contact with a game |
| VI. Strict and Explicit TypeScript | passes | Definitions and answers are checked with Zod |
| VII. Accessible, Server-Rendered Interfaces | passes | The page renders on the server and works with a keyboard and on a phone. The list of past seasons fails alone. Search engines get title and description without scripts |

## Design

### Parts

| File in `apps/api/src/modules/seasons` | Stage | Purpose |
|---|---|---|
| `calendar.ts` | A | Pure: `seasonOf(instant)`, `boundsOf(seasonId)`, `seasonBefore`, `seasonAfter` |
| `multiplier-of-level.ts` | A | Pure: `multiplierOfLevel(level)` and the largest multiplier. Exported for 009 and the simulation of 028 |
| `ensure-seasons.ts` | A | Adds missing rows of `season` up to the next month |
| `definition.ts`, `check-definition.ts` | A | `applyDefinition` for the kind `season`, `definitionOf(tx, seasonId)` with the defaults, `runningSeason(tx, instant)` with identifier, name, theme and end for 004 and 024. Both give texts for all languages, and the caller chooses one, `levelTrackInUse(tx, trackId, now)` |
| `loyalty-multiplier.ts` | A | `loyaltyMultiplier(tx, accountId, seasonId)` |
| `conditions.ts` | B | The interfaces of the closing, and the order in which the conditions are asked for |
| `close-season.ts`, `closing-lock.ts` | B | The transaction of the closing, and the lock that it shares with deletions |
| `closing-loop.ts`, `alarm.ts` | B | When to try, and when to call for a person |
| `results.ts` | A | `seasonResults(tx, { seasonId, upToPlace?, accountId? })`, `isFinalized(tx, seasonId)` and `seasonState(tx, seasonId, now)`, which is one of the states of the data model or nothing for an unknown season. The results are only the final ones: a season that is not finalized has none. For 011 and 016 |
| `account.ts` | B | `AccountParticipant` of 003 |
| `routes.ts` | A | Answers of the [HTTP contract](./contracts/http-api.md) |

### Interfaces that others implement

They are defined here and passed by the composition root, so this module imports none of these features.

| Interface | Operation | Implemented by |
|---|---|---|
| `ClosingConditions` | One question `(tx, end) => Promise<boolean>` for each of `sessions`, `tournaments` and `events`. This module decides about their order | 007 for paid sessions, with `hasOpenSessions({ chargedBefore: end })`. 021 for tournaments, with `hasOpenTournaments({ endedUntil: end })`, because one that ends exactly at `end` belongs to this season. 007 for waiting events, with `hasPendingEvents({ occurredBefore: end })` |
| `SeasonStandings` | `page(tx, seasonId, after, limit)` returns account, XP, level and the instant at which the XP was reached, by account | 011 |
| `SeasonOrder` | Compares two entries | `seasonOrder` of 016, a pure function |
| `LevelTracks` | `exists(tx, trackId)` | 011. Only definitions use it, so stage A gets an empty list until 011 exists |

`blockedAccounts(tx, instant)` of 003 is imported directly, because 003 does not know seasons.

### Season of a cause

`seasonOf` reads year and month of the instant in UTC. Whoever creates a consequence passes the instant of the cause. "Tournament that ends on 1 February at 00:00:00.000" belongs to January because
its consequences carry the last millisecond before the end, a rule of the [foundations](../../docs/design/foundations.md#time). XP, places and definitions are stored under the identifier of the season, so at 00:00 a new
identifier simply has no rows: level 1, no XP, no place. Nothing else has a season in its key, so nothing else is touched. Resetting needs no job.

### Rows of seasons

`ensureSeasons(tx, now)` inserts every missing season from the last known one to the one after `now`, with `on conflict do nothing`. An empty table starts with the current season, which then is the first one of the platform. It runs before the API
accepts requests, and in the loop. After "Backend stopped on 30 January and started on 2 February" and "Backend stopped from 20 January to 3 March" the rows are therefore there before the first request.

### Closing

The loop runs at the start of the process and every 30 seconds, one pass at a time. A pass takes the oldest season that ended and is not finalized. Later ones wait for it. After a
finalization, the next pass follows at once.

1. **Conditions**, in a short transaction of their own and in this order, each in a new statement: open sessions, open tournaments, waiting events. `hasOpenSessions` takes the start lock of 007 and is
   the first lock of this transaction. The transaction ends before step 2, so no start of a player waits while results are written. If one is open, the pass stores its name in `season.waiting_for` and ends. The order matters: sessions and
   tournaments write events with their last change, and an event that causes another one writes it in the transaction that records its own consumption. So once sessions and tournaments are done,
   waiting events can only end, and "none" stays true. `hasOpenSessions` waits for starts that are being committed, which covers "Charge at 23:59:59.900 that is stored at 00:00:00.200".
   The achievement that is noticed at 00:05 is such a waiting event until its XP is stored.
2. **One transaction**:
   1. `pg_advisory_xact_lock` with the key of the closing. A second closing waits here, then finds `finalized_at` set and ends.
   2. Read all pages of `SeasonStandings`, 1000 accounts each, and the accounts that are blocked now.
   3. Sort with `SeasonOrder`, give places from 1 to everybody who is not blocked.
   4. Insert `season_result`, 1000 rows for each statement.
   5. Update `season`, setting `finalized_at`. This waits for the shared locks of provisional grants.
   6. Write `season.finalized` with `publish` of 007, with the last millisecond of the season as `occurredAt`.
3. If 5 seconds pass at a lock (`lock_timeout`), the transaction ends without an effect, and the next pass tries again.

Everything becomes visible with the commit, so there is no state in which only some results exist. A stop at any point leaves nothing behind, and the repetition calculates the same results, because XP of this season cannot change any more. A season without XP
runs through the same steps without rows. Players are not held up: the only lock they can meet is that of step 5, which is held until the commit directly after it.

### Deletion of an account during the closing

The participant of this feature takes the lock of the closing in shared mode before it removes results. If the deletion comes first, the closing waits, and then reads standings without the account. If the closing comes first, the deletion waits and then removes the new result.
The participant of 011 has removed the XP in the same transaction. A deletion holds only locks of its own account while it waits, and the closing waits for none of these.
The closing itself locks no account and no wallet, because it grants nothing. The correction of stitches afterwards belongs to 009 and starts with `lockAccount`.

### Multiplier

`loyaltyMultiplier(tx, accountId, seasonId)` returns `{ permille, final, level }`:

1. No row for the season before exists: 1000, final. This is the first season of the platform.
2. The season before is finalized: the level of the result in exactly this season, `multiplierOfLevel(level)`, or 1000 without a result. "Level 40 in January, no XP in February, session in March" therefore gives 1000.
3. Otherwise it reads the row again with `for share`. If it is finalized by now, step 2 applies. If not, the answer is 1000 and not final, and the lock stays until the end of the transaction of the caller. The finalization has to wait for it, so
   009 finds every provisional grant afterwards.

Finalized results never change, so the multiplier of an old season stays the same and needs no copy.

### Fixed results

A trigger on `season_result` refuses every update, and every insert for a season with `finalized_at`. Only a deletion is possible. 011 asks `isFinalized` before it awards XP and refuses. No function of this module corrects a result.
A finalization is logged at `info` as `season finalized` with the season, the number of results and the duration.

### Alarm

A pass that finds a condition open more than 1 hour after the end logs at `error` with season, waiting time and `waiting_for`, and reports it to the error tracking, if `alarmed_at` is null or 1 hour old. It sets `alarmed_at` in the same transaction, so neither a restart nor a second process repeats the alarm. A season that only waits for the one before it has no alarm of its own: that of the oldest one names the cause. An
error of the closing itself is treated the same way with `waiting_for = closing`. The runbook in `docs/infrastructure/deployment.md` gets a section that says how to find the cause of each condition.

### Definitions

[The contract of the kind](./contracts/season-definition.md) has the fields. `applyDefinition` locks the row of the season, creates it if it is further ahead, and checks what the form of the document cannot show: one document for each season, the month of a document never changes, the season is
not finalized, and the level track is known and only changes while `now` is at least 60 seconds before the start. 023 has checked the form, the permission and the order of the versions before, and refuses a withdrawal by itself. The clock is read after the lock. A transaction here ends within the 5 seconds of the request, so no change can be committed after the start.
`definitionOf` returns `classic`, no name, no description and no track where nothing was published. 011 uses its default track for "no track", and the page forms the name of the month.

### Page

`/season`, linked from `/rankings` and not part of the navigation. The page asks for the texts with `locale`, which follows from its address. The time left is calculated from `now` and `endsAt` of the answer, so a wrong clock of the
device does not matter. When it reaches 0, the page loads the season again. The past seasons are a section of their own with a private query. A guest sees an invitation to sign in instead, and no request is sent.

**Stored copies.** The Platform API answers with `private, no-store`. Only the web server lets a page for guests be stored, by [the rules of 024](../024-lobby-content/plan.md#caching). The route is marked as shareable, and its loader gives
`N = max(0, min(60, whole seconds from now to endsAt − 5))` from `page-age.ts`. The 5 seconds are the time limit of the request to the Platform API. With 0 nothing is stored, so "Guest opens the page 10 seconds before the end of the season" gets at most
5 seconds, and no copy outlives its season. The HTML can still be a minute old. So the browser reads `GET /v1/season` again as soon as the page has started, and the time left follows this answer. That is "Page from a copy that is 40 seconds old".

**Search engines.** The route is listed in `listing.ts` of 024 and uses its `describe-page.ts`. The canonical address is `/season` without parameters.

| Part | Text |
|---|---|
| Title | The name of the season, with " \| Knit Arcade" behind it if both together have at most 60 characters. A name alone never has more |
| Description | A fixed sentence of the catalog with the last day of the season in UTC and what starts again. It never has more than 160 characters. The description of the administrator can be longer and is only on the page |
| Picture | The one for shared links of the platform |

If the running season cannot be read, the page has the status 503 with the message and a button to repeat. 024 then neither lets it be stored nor listed.

### Failures

| Failure | Behaviour |
|---|---|
| PostgreSQL is down | 503 `unavailable`. The loop tries again with the next pass |
| Valkey is down or empty | No effect on this feature. Consumers write to Valkey after their commit, so a loss never delays the closing |
| The process stops in the closing | PostgreSQL rolls back. The first pass after the start repeats it |
| An event cannot be processed | The season waits, and the alarm names it. Multipliers of the new season stay at 1000 and are corrected by 009 later |
| CMS is down | No effect. Accepted definitions are in PostgreSQL |

### Transition

There are no seasons today. The first start after the migration creates the current season as the first one, in the middle of a month if it has to be. It is shorter for the players, and its end is the normal one.

### Test strategy

| Layer | What is observed | Data, time, isolation |
|---|---|---|
| Unit, `apps/api` and `apps/web` | Boundaries, multipliers, the age of a copy. Properties: each instant is in exactly one season, the multiplier stays between 1000 and 1500 | Generated instants and levels. The clock is an argument |
| Contract, `tests/contract` | The definition of a season: accepted and refused documents | Fixed documents |
| Integration, `tests/integration` | Rows, places, events, locks, the alarm and HTTP answers. Two loops at the same time. A closing that fails or loses its connection after each of its steps. The process of the API, which closes by itself | Own PostgreSQL for each file. The clock is moved over a boundary. What is open and who is blocked is said by the test, except in the composed tests, which use the real modules |
| End to end, `tests/e2e` | The page as a guest and as a player in both projects, keyboard, axe, 320 pixels | Results are put into the database of the suite. For loading and errors, the browser holds or replaces the answer |

SC-001 is tested with a clock of the test and the closing every 30 seconds, SC-002 with 10 000 rows and the real clock while another connection starts and settles a session in the middle of the closing.

## Project Structure

### Documentation (this feature)

```text
specs/026-seasons/
├── spec.md, edges.md, scenarios.md, checklists/requirements.md
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/http-api.md, contracts/season-definition.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/api/src/modules/seasons/                     # calendar, definitions, closing, multiplier, routes
apps/web/src/routes/season.tsx                    # route of the page
apps/web/src/features/season/                     # running season, past seasons, age of a copy
apps/web/src/texts/en/season.ts                   # texts in the catalog of 025
packages/contracts/src/season.ts                  # Zod schemas of the HTTP contract and of the definition
packages/database/src/migrations/<next>-seasons.ts
tests/contract/src/season-definition.test.ts
tests/integration/src/season-*.test.ts
tests/e2e/src/season-page.spec.ts
docs/infrastructure/deployment.md                 # what to do after the alarm
```

**Structure Decision**: one module by capability, as in ADR-0004. One migration for both stages. The suites exist already, so `specknit.toml` does not change.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| None | | |

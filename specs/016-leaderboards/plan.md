# Implementation Plan: Leaderboards

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

> **State**: designed, not built. Every path below is a future one, unless the text says that it exists.

## Summary

A module `leaderboards` in the Platform API. The season ranking is a sorted set in Valkey, which a loop in the API keeps equal to the XP in PostgreSQL and builds
again when it is missing. Meanwhile, PostgreSQL answers. The ranking of a game is a small table in PostgreSQL. A page shows both, and the page of a game shows
the first places.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26. Two short Lua scripts that run in Valkey

**Primary Dependencies**: Hono, Kysely, iovalkey, Zod, TanStack Start, Router and Query. New for tests: `fast-check`

**Storage**: Valkey for the season ranking, which can be rebuilt. PostgreSQL, schema `platform`, for the best scores

**Testing**: Vitest for units and with Testcontainers, Playwright for `desktop` and `phone`

**Target Platform**: The existing Platform API and web application

**Project Type**: Module of the modular monolith, and a feature of the web application

**Performance Goals**: Visible after 5 seconds. Rebuild of 10 000 players within 30 seconds. Reading within the budget of the platform quality

**Constraints**: 128 MB for all of Valkey, which may evict any key. One process of the Platform API. No access to Valkey inside of a transaction

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web),
[backend](../../.specify/memory/stack.md#backend), [data](../../.specify/memory/stack.md#data),
[testing](../../.specify/memory/stack.md#testing), [proposed](../../.specify/memory/stack.md#proposed).
Accepted: [ADR-0003](../../.specify/memory/adr/0003-render-the-web-application-with-tanstack-start.md),
[ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0006](../../.specify/memory/adr/0006-use-valkey-only-for-ephemeral-data-that-can-be-rebuilt.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0020](../../.specify/memory/adr/0020-expand-the-schema-first-and-migrate-in-a-one-off-container.md).
**Proposed, needs acceptance by the owner before implementation**:
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md),
[ADR-0034](../../.specify/memory/adr/0034-use-utc-and-close-seasons-only-when-nothing-is-open.md),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md) for `fast-check`,
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md).

**Scale/Scope**: 10 000 players in a season, 3 games at the start, 2 paths, 1 page and 1 section

## Constitution Check

Checked against version 1.0.0, which is in force, and against the proposed 2.0.0.

| Principle | Result |
|---|---|
| I. Specification First | Pass. The order, the ties and all limits are in the specification |
| II. Verification Is Evidence | Pass. The suites are existing sources of the gate, and nothing has run yet |
| III. Modular by Capability | Pass. One module that reads others through functions passed to it. This feature adds no process |
| IV. Server Authority | Pass. Valkey only has a copy, and nothing of value follows from it |
| V. Games Are Independent and Untrusted | Pass. A score comes from a settled session and never from a game client |
| VI. Strict and Explicit TypeScript | Pass. Parameters and the answers of the scripts are checked with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. A native table, rendered on the server. A failure only affects its section |

The result is the same after the design. The amendment 2.0.0 is not needed for this module, only for the Game Server, without which no session is settled in production.

## Design

### Order

`season-order.ts` exports `seasonOrder(a, b)`, a pure comparison of `{ xp, xpReachedAt, accountId }`: more XP first, then the earlier instant, then the lower identifier.
Seasons uses it for the final places. The same order exists in three forms: this function, the `order by` of `seasonXp` in progression, and the sorted set. A test
compares all three with the same generated players.

### Season ranking in Valkey

Each season that is not final has three keys, with a random `generation` for each rebuild:

| Key | Type | Content |
|---|---|---|
| `rank:season:<season>:<generation>:order` | sorted set | Score `−xp`, member `<13 digits of xp_reached_at in ms>:<account>` |
| `rank:season:<season>:<generation>:members` | hash | Account → its member in the set |
| `rank:season:<season>:<generation>:meta` | hash | `count`, the number of players |

Valkey sorts equal scores by the member, byte by byte. The fixed width puts the earlier instant first and then the lower identifier, so ties need no further step. XP stays far below
the integers that a score holds exactly.

- `begin.lua` starts a generation: it creates `meta` with the `count` 0. Nothing else ever creates `meta`.
- `apply.lua` gets a list of accounts with their XP, or with nothing for those that have no place. It first checks that `meta` exists and that the sizes of the set and of the hash equal `count`.
  Otherwise it writes nothing and answers `incomplete`. Then it removes the old member of each account, adds the new one, and sets `count`. It runs as one step.
- `check.lua` makes only this check.
- `read.lua` gets the number of first places and an optional account. It first makes the same check. If it fails, it answers `incomplete`. Otherwise it returns the first places, and the place of the account with its neighbours, from one state.

The current generation of each season is a variable of the process, and never stored. A new process therefore knows none and builds all rankings again. All keys expire
after 40 days, so that nothing of a stopped process stays.

### Keeping it current

`projector.ts` is one loop in the API that runs every 500 ms and never twice at the same time. It has a set of accounts to refresh for each season that is not final.

1. The consumer `leaderboards.season` of `xp.awarded` and `account.closed` writes nothing. It returns a function that adds the account to this set after the commit, as the
   [outbox](../007-game-sessions/contracts/domain-events.md#consuming) demands. It never waits for Valkey, so a failure of Valkey cannot stop events, and with them the closing of a season.
2. Every 2 seconds the loop reads `blockedAccounts(tx, now)` and adds each account that joined or left this list since the last time. A block that ends by itself is
   found like this.
3. In the same run, the loop leaves out seasons that `openSeasons` of seasons no longer lists, and checks that the store still has every current ranking.
4. The loop takes the accounts of the set, reads their present XP with `seasonXp(tx, { seasonId, accountIds })` in one query, treats blocked ones as absent, and passes all to `apply.lua`.

Because it always reads the present value, repeated, late and reordered events lead to the same entry. If the process stops after an event was consumed and before
Valkey was written, the next process builds everything again. If writing fails or is answered with `incomplete`, the loop forgets the ranking, so that PostgreSQL answers until it was built again.
Each script gets 3 seconds. After that it counts as failed, because the client would repeat it on new connections for as long as these are silent.
An award after a full loss therefore never creates a ranking with this one player.

Time until a change is visible: the outbox delivers normally within 1 second, the block list is at most 2 seconds old, the loop adds 0.5 seconds. That leaves at least 2.5 of the 5 seconds.

### Rebuild

The loop starts a rebuild for each season that is not final when it has no generation, when a script answered `incomplete`, or when the present one is an hour old.

1. Take a new generation, and create its `meta` with `begin.lua`. A complete one from before stays the current one meanwhile.
2. Read the XP of the whole season with one `seasonXp`, without blocked accounts, and send them to `apply.lua` in parts of 1000. One query has one state, so nobody can move between two parts.
3. Apply the accounts that were added to the set meanwhile, with their present XP. A change before the query is in its answer, and one after it is in the set or will be.
4. Run `check.lua`. If it agrees, make the generation the current one, and delete the keys of the one before.

If a script answers `incomplete` in step 2, 3 or 4, the store was lost meanwhile. The loop drops this generation, and begins again with step 1 within 2 seconds.
The hourly rebuild replaces a comparison of both stores: it needs the same reading, and repairs a difference instead of only finding it.

If Valkey cannot be reached, the loop tries again every 2 seconds. There is one log line for the start of the failure and one for its end.

### Reading

`GET /v1/leaderboards/season` in [http-api.md](contracts/http-api.md):

1. Ask `seasonState(tx, seasonId, now)` of seasons for the state: `running`, `closing`, `finalized`, or nothing for a season that has not begun or has no row, which is answered with 404. The running season is answered also before it has its row. A malformed
   identifier gets the same answer without a question.
2. For a `finalized` season read the results of seasons, see below.
3. Otherwise run `read.lua` with a time limit of 200 ms. Without a current generation, on `incomplete`, on an error or after this time, read PostgreSQL: `seasonXp` with a limit of 100
   and the blocked accounts excluded, `seasonXpPlace` for the own place, and the neighbours by `seasonXp` around it. These queries run in one read-only transaction with
   `REPEATABLE READ`, because places and neighbours have to come from the same state.
4. Get nicknames and appearance with `publicPlayers`, in groups of 100. `avatar` and `frame` of the answer have the name and the picture of these items, with `alt` in the language of `locale`, so that a page can show them with `PlayerBadge` of 004. If one is missing, the account was blocked or deleted in the last seconds: read PostgreSQL once as in step 3 with
   the present list of blocks, instead of showing a gap.
5. Compute the level with `levelForXp` of progression, mark the own entry, and leave out every identifier.

A process without a ranking at its start serves from PostgreSQL. Readiness does not wait for the rebuild.

### Ranking of a game

The consumer `leaderboards.game` of `game_session.settled` calls `lockAccount` and then writes `game_best_score`, in the transaction of the delivery. A score of 0 and a deleted account end there. The statement inserts the score, or replaces it only
if the new one is higher, or equal with an earlier settlement. The season follows from `chargedAt`. Refunds have an event of their own, and demo sessions have none.

The table has an index in the order of the ranking, so 50 rows and a count for the own place need no copy in Valkey. The loss of Valkey does not concern it. Blocked accounts are excluded in the query.
`gameTitles` tells whether the game is offered. If not, the answer is 404.

**First fill.** It covers sessions that were settled before this feature existed. When the API starts and `game_ranking_fill` has no row for the running season, the module fills in the background:

1. Read `settledSessions(tx, { seasonId, after })` in pages, each in a short transaction, from the first one on.
2. For each account of a page, open a transaction, call `lockAccount`, and skip the account if it is `closed`. Otherwise write its best score of each game with the same statement as the consumer.
3. After the last page, insert the row of the season into `game_ranking_fill`.

If the process stops, the row is missing, and the next start begins again. If a step fails, the loop begins again after 30 seconds. Repeating changes nothing, because the statement only replaces a score with a better one. An event that is consumed before or during the fill does no
harm for the same reason. Accounts are locked one at a time, and a deletion either comes first and is seen, or comes later and removes the rows.

### Finished and closing seasons

This module reads `seasonState` and `seasonResults(tx, …)` of seasons, the latter for the places up to 100 and for one account. Seasons does not import this module: the composition root will pass `seasonOrder` to its closing (026, stage B).

- From 00:00 on the first, the clock leads to the new season, whose ranking is empty. The one before is `closing`: its ranking is still kept current and carries the mark `provisional`.
- The consumer `leaderboards.final` of `season.finalized` removes the rows of `game_best_score` and `game_ranking_fill` for this season and earlier ones. The loop drops the keys
  with its next look, because the season is not open any more.
- For a final season a place without a result belongs to a deleted account, and a result without an entry in `publicPlayers` to a blocked one. Both become an entry with the place alone, which the
  page shows as "Former player".

### Web

`/rankings` is rendered on the server. Its parameters `game` and `season` select the view, so each view has an address. It has a native `<table>` with a caption, and the own row has the text "You".
Below 640 pixels the appearance shrinks and the level moves below the nickname, inside of the same cell, so nothing scrolls sideways. If the own place is behind the first 100, a second table "Your place" follows.
The section on the page of a game has the first 10 places, the own place and a link to the whole ranking. `GamePlaces` shows both. An open page leads to the season before the running one, and the past seasons of a player lead to their rankings. Both read again when the window gets the focus and after 30 seconds.
The section waits at most 10 seconds, as FR-016 of game-catalog demands. The web application passes the language of the address as `locale`.

**Search engines and cache.** The route uses `describe-page.ts` of 024 for title, description, canonical address and shared links. The canonical address is `/rankings` without parameters. `listing.ts` of 024 lists
only the view without parameters. With `game` or `season`, or if the ranking cannot be read, the loader says that the page is not listed. The route is not marked as shareable, so the web server answers with `private, no-store`: a ranking of
a minute ago would break FR-004.

### Failure behaviour

| Failure | Result |
|---|---|
| Valkey is empty, or evicted one key | The next reading or the next change notices it, PostgreSQL answers, and the loop builds the ranking again |
| Valkey is down | PostgreSQL answers. Best scores are not concerned |
| PostgreSQL is down | 503 `unavailable`. The section says so and offers another try. No old ranking is shown |
| Valkey is emptied during a rebuild | `apply.lua` or `check.lua` answers `incomplete`, and the rebuild begins again |
| The API stops during the first fill | The row in `game_ranking_fill` is missing, and the next start fills again |
| The API stops during a rebuild | The next process starts again. The keys of the unfinished generation expire |
| `publicPlayers` fails | 503, because a ranking without names is of no use |
| An event is delivered twice | The set of accounts already has it, or the statement changes nothing |

### Transition

Nothing about rankings exists today. One expanding migration adds two tables. The season ranking builds itself at the first start, and the first fill
takes over the best scores of the running season. Until it is complete, the ranking of a game may miss earlier scores.

### Observability

Log lines: `season ranking rebuilt` (info, with season, players and duration), `season ranking incomplete` (warn, with the reason), `best scores filled` (info, with season, sessions and duration), `best scores not filled` (error), `season rankings cannot be kept` (warn) and
`season rankings are kept again` (info). None names a player.

### Edge cases and where they are produced

| Case | Produced by |
|---|---|
| Two players reach 500 XP in the same millisecond | The identifier at the end of the member, and of the `order by` |
| The own places 100 and 101 | `read.lua` returns neighbours only for a place above 100 |
| The own place is the last of 130 | `read.lua` returns the neighbours that exist |
| All stored rankings are lost while XP is awarded | `incomplete`, reading from PostgreSQL, and step 3 of the rebuild |
| All rankings are lost and an award is applied before the next reading | `apply.lua` finds no `meta`, writes nothing and answers `incomplete` |
| The rankings are lost between two pages of a rebuild | The same check for the next part, and `check.lua` before the end |
| The first fill stops after half of the sessions | No row in `game_ranking_fill`, so the next start fills again |
| An account is deleted before its old scores are taken over | `lockAccount` answers `closed` |
| Only the sorted entries of a season are lost | `count` differs from the size of the set |
| The store cannot be reached for 60 seconds | Time limit of 200 ms and reading from PostgreSQL |
| The report about 300 XP arrives after the one about 400 XP | The loop reads the present XP |
| A best score of 900 is reached a second time | The statement keeps the earlier settlement |
| A session is abandoned with a score of 40 | The event of the settlement has the score whatever the outcome is |
| A session charged on 31 January is settled on 1 February | Season from `chargedAt` |
| The ranking of a hidden game is opened | `gameTitles` |
| A block of one hour ends without a report | Step 2 of the loop |
| The ranking of January is read at 00:05 on 1 February | State `closing` |
| A player of the first 100 of a finished season is deleted | Gap in the places |
| The seasons 2026-13, 1999-01 and the next month are asked for | No state |

## Test Strategy

| Layer | What is observed | Data, time and isolation |
|---|---|---|
| Unit, `apps/api` | `seasonOrder`, the form of a member, gaps of a finished season | Pure functions |
| Integration, `tests/integration` | Answers of the module and of HTTP, also after emptying, damaging and stopping Valkey | Real PostgreSQL and Valkey in containers, own ones for each file. 10 000 players come from one `insert … select generate_series`. The clock is an argument. The loop is started by the test one step at a time, except for the tests of the limits of 5 and 30 seconds, which use the real clock and wait for the condition |
| Properties, in the integration suite | SC-002: generated sequences of awards, repetitions, blocks and rebuilds against sorting in the test | `fast-check` with a printed seed. Keys have a prefix for each run |
| End to end, `tests/e2e` | Page and section in the browser, with axe, keyboard and 320 pixels | Players prepared through the modules, failure by a proxy in front of the API |

The integration tests use the real modules. Only the closing of a season has a stand-in, which writes the results and `season.finalized`, until stage B of 026 exists. How the platform behaves with 100 people at the same time is measured by 028.

## Project Structure

### Documentation (this feature)

```text
specs/016-leaderboards/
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
    └── http-api.md
```

### Source Code (repository root)

```text
apps/api/src/modules/leaderboards/
├── dependencies.ts         # types of the functions that other modules offer
├── season-order.ts         # with season-order.test.ts
├── ranking-store.ts        # keys and scripts in Valkey
├── projector.ts            # loop, consumer, rebuild
├── shown-players.ts        # places with their public players
├── read-season.ts
├── final-season.ts         # with final-season.test.ts
├── game-scores.ts          # consumers, reading
├── fill-scores.ts          # first fill
├── account-participant.ts  # export and deletion
├── routes.ts
└── index.ts
packages/contracts/src/leaderboards.ts
packages/database/src/migrations/0018-create-leaderboards.ts
apps/web/src/features/leaderboards/
├── ranking-view.ts           # what an address asks for
├── ranking-queries.ts
├── read-rankings.server.ts
├── rankings-page.tsx
├── ranking-table.tsx
├── ranking-rule.tsx
└── game-ranking.tsx
apps/web/src/texts/leaderboards.ts
apps/web/src/routes/rankings.tsx
tests/integration/src/leaderboards-*.test.ts
tests/e2e/src/rankings.spec.ts
```

**Structure Decision**: one module in the API and one feature directory in the web application, like the existing `health` and `game-frame`. The scripts are strings in `ranking-store.ts`, because the bundle of the API
has no other files.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | | |

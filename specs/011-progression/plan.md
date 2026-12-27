# Implementation Plan: XP and levels of a season with their rewards

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

> **State**: built, except for what waits for other features. The list is at the end of [tasks.md](tasks.md#tags-that-are-still-to-be-set).

## Summary

A module `progression` in the Platform API with one entrance for value, `awardXp`. It adds XP to a row for each player and season, grants
the rewards of all levels that this reaches, and writes events, all in the transaction of the caller. Sessions call it through the
participant of the settlement, tournaments through their event, quests and achievements directly. A page shows the result.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Hono, Kysely, Zod, TanStack Start, Router and Query. New for tests: `fast-check`

**Storage**: PostgreSQL, schema `platform`. No data in Valkey

**Testing**: Vitest for units and with Testcontainers, Playwright for `desktop` and `phone`

**Target Platform**: The existing Platform API and web application

**Project Type**: Module of the modular monolith, and a feature of the web application

**Performance Goals**: `awardXp` without a new level adds about 9 statements to a settlement, most of them by a primary key. The budgets for settlements and reading are those of
the platform quality

**Constraints**: Integers only. The clock is an argument. No statement outside of the transaction of the caller

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web),
[backend](../../.specify/memory/stack.md#backend), [data](../../.specify/memory/stack.md#data),
[testing](../../.specify/memory/stack.md#testing).
Accepted: [ADR-0003](../../.specify/memory/adr/0003-render-the-web-application-with-tanstack-start.md),
[ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0009](../../.specify/memory/adr/0009-settle-the-virtual-economy-on-the-server.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0020](../../.specify/memory/adr/0020-expand-the-schema-first-and-migrate-in-a-one-off-container.md).
**Accepted by the owner on 2026-12-27, after this plan was written**:
[ADR-0030](../../.specify/memory/adr/0030-publish-from-the-cms-as-versioned-commands-of-the-platform.md) for level tracks,
[ADR-0032](../../.specify/memory/adr/0032-record-all-value-in-one-double-entry-ledger-with-two.md),
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md),
[ADR-0034](../../.specify/memory/adr/0034-use-utc-and-close-seasons-only-when-nothing-is-open.md),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md) for `fast-check`,
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md).

**Scale/Scope**: 10 000 players in a season, about 15 awards for each active player and day, 1 page, 1 definition kind

## Constitution Check

Checked against version 1.0.0, which was in force until 2026-12-27, and against version 2.0.0.

| Principle | Result |
|---|---|
| I. Specification First | Pass. All limits and edge cases are decided in the specification |
| II. Verification Is Evidence | Pass. The suites are existing sources of the gate, and nothing has run yet |
| III. Modular by Capability | Pass. One module, explicit arguments, no import of a module that depends on it. This feature adds no process |
| IV. Server Authority | Pass. PostgreSQL is the only store. Awards are atomic, idempotent and recorded |
| V. Games Are Independent and Untrusted | Pass. No game and no message of a game reaches this module |
| VI. Strict and Explicit TypeScript | Pass. Definitions are checked with Zod, `source` is a closed union |
| VII. Accessible, Server-Rendered Interfaces | Pass. The page is rendered on the server, and a failure only affects its section |

The result is the same after the design. The amendment 2.0.0 is not needed for this module. It is needed for the Game Server and the CMS, so in production
sessions are only settled and tracks only published after it is in force.

## Design

### Entrance `awardXp`

`awardXp(tx, { accountId, source, sourceId, baseXp, occurredAt })` runs these steps. Only the source `session` can be boosted, so no caller says it:

1. Check that `baseXp` is an integer of at least 1, and for a fixed source one of the values of the table below. Otherwise throw `invalid_award`.
2. `lockAccount(tx, accountId)`. A deleted account ends here with `account_closed`, and nothing is written. Then `lockWallets(tx, [accountId])`, always, because only a
   later step shows whether a level pays beads. Then read the clock.
3. Read the award with the same account, source and source identifier. If it is there with the same `baseXp` and `occurredAt`, return it with
   `repeated: true` and with the sum and the levels of that time. If they differ, throw `award_conflict`.
4. `seasonOf(occurredAt)`. If `isFinalized(tx, seasonId)` of seasons is true, throw `season_final`.
5. `xp = floor(baseXp × permille / 1000)`, with `effectiveBooster(tx, accountId, "xp", occurredAt)` for `session`, otherwise 1000.
6. Insert or raise the progress with the clock as `xp_reached_at`, and compute the level before and after from the new sum.
7. Insert the award with this sum.
8. For each level in between, in rising order: `grantBundle` with the source `level`, the key `level:<season>:<level>` and the bundle of the level, and a row in `level_reward`.
9. Publish `xp.awarded`, and `level.reached` for each level.

The result is `{ status: "awarded", xp, boosterPermille, seasonXp, level, levels, repeated }` or `{ status: "account_closed" }`.

| Source | `sourceId` | `baseXp` | Boosted | Caller |
|---|---|---|---|---|
| `session` | Game session | Spend | yes | `settlement.ts` |
| `active_day` | Day of the charge | 50 | no | `settlement.ts` |
| `quest` | Quest | 50 | no | 013 |
| `achievement_tier` | `<achievement>:<period>:<tier>` | 100, 250, 500 | no | 012 |
| `tournament_participation` | Tournament | 100 | no | `tournament-awards.ts` |
| `tournament_place` | Tournament | 1000, 600, 400 | no | `tournament-awards.ts` |

The amounts are the constant `XP_AMOUNTS` in `xp-amounts.ts`, which 012, 013 and the simulation of 028 import. No caller has a number of its own.

### Locks and simultaneous awards

The locked account makes all awards of a player run one after the other, so two awards never read the same progress. The order is the one of the
[foundations](../../docs/design/foundations.md#transactions): account, wallet, season progress, then everything else. `grantBundle` locks account and wallet again, which are held already, and then
boosters and items, which come last. Two calls in one transaction, such as participation and place, or session and active day, therefore never go back to an earlier lock.
A caller that takes any lock before `awardXp`, or writes rows of its own, must have locked the account first. This holds for the consumers in 012 and 013.

The unique keys of the awards and of the level rewards stand behind that. If the order of locks were wrong somewhere, they would turn a double reward into an error.

### Sessions

`settlement.ts` implements `SettlementParticipant`. It runs after loyalty, when account and wallet are locked. It awards `session` with the spend, and then `active_day` with the day of the charge. For the
second one it first looks for the award of this day and skips it if it exists: another session of the day has another instant, and would be a conflict and no repetition.
A refund never calls the participant.

The participant returns `{ xp, boosted, activeDayXp, levels }`. 007 stores it as `effects.progression` with the session and gives it to the player, so this module needs no second way from a session to its XP.
The booster is read at the instant of the charge, so one that starts later, also from a level reached meanwhile, has no effect.

### Tournaments

`tournament-awards.ts` is the consumer `progression.tournament` of `tournament.finalized`. Its function `accountsOf` names the participants with a place, so the
[outbox](../007-game-sessions/contracts/domain-events.md#consuming) makes one delivery with one transaction for each of them, and 1000 participants never hold 1000 accounts at once. Each delivery awards the participation and, for the first three, the place.
If the process stops in between, the open deliveries follow after the start, and a repeated one finds its awards. `occurredAt` is that of the event, the last millisecond before the
end. Seasons waits with the closing until all deliveries are consumed. A participant whose account was deleted meanwhile ends with `account_closed`.

### Levels

`levels.ts` has two pure functions: `xpForLevel(n) = 200 × (n − 1) + 25 × (n − 1) × (n − 2)`, and `levelForXp(xp)`, which takes the highest level up to 60 from a table of 60 thresholds.
The level is not stored, so it cannot contradict the XP.

`level-rewards.ts` builds the bundle: 50 beads, and for each fifth level a booster `xp` and the item of the track. The answer of `grantBundle` tells whether the
item or its compensation was given, which is stored for the page. If anything in it fails, the exception ends the whole transaction of the caller.

### Tracks

Seasons names a track for a season, and progression knows the tracks. Progression reads `definitionOf(tx, seasonId)` and `levelTrackInUse(tx, trackId, now)` of seasons. In the other direction there is no import: seasons
defines the interfaces `LevelTracks` and `SeasonStandings`, progression implements them, and the composition root passes them in.

`applyDefinition` for the kind `level-track` runs under the lock that the [publication](../023-content-management/contracts/publications.md) holds for each document. It reads the clock, and refuses a new version with `track_in_use` if `levelTrackInUse` says
so. Seasons owns the exact moment, 60 seconds before the start, so that no change is committed after it. An accepted track of a future season can be replaced by a higher version. The default track is a constant with the fixed identifiers of
the 12 items 6 to 17 of the [shop](../015-shop/data-model.md), in rising order of the levels. It is no definition, so nobody can withdraw or change it. The document is in [level-track.md](contracts/level-track.md).

### Reading

| Function | For | Result |
|---|---|---|
| `levelForXp(xp)`, pure | 016 | Level for an amount of XP |
| `levelOf(tx, accountId, seasonId)` | 004 | Level, 1 without a row |
| Later: `seasonXp(tx, { seasonId, accountIds?, after?, limit?, exclude? })` | 016 | Rows with account, XP and `xp_reached_at` in the order of the season ranking |
| Later: `seasonXpPlace(tx, { seasonId, accountId, exclude? })` | 016 | Place by counting those ahead, or null |
| Later: `seasonStandings.page(tx, seasonId, after, limit)` | 026, as its interface `SeasonStandings` | Rows with account, XP, level and `xp_reached_at`, by account |

The functions marked as later come with the feature that calls them, because nothing uses them before.

`GET /v1/progression` is in [http-api.md](contracts/http-api.md). It reads the season of the clock, so at 00:00 on the first the page shows level 1, although
awards for the season before may still arrive.

### Web

The page `/progress` is rendered on the server for a signed-in player. It has the level and a native `<progress>` with its value as text, the ordered list
of 60 levels in groups of five, and the sums for each source. It is reached from the rewards page, the account menu and the result of a session. The result of a session gets a
component `SessionProgress` from this feature. It gets `effects.progression` by props and never asks itself: the play page of 006 reads the session with the query of 007, on the
one schedule for all parts of the result. So this part has no query of its own. The page passes the language of its address as `locale`. New levels are announced, because the
whole result of a paid session is a live region. Nothing moves, so reduced motion changes nothing.

### Failure behaviour

| Failure | Result |
|---|---|
| Process stops during an award | PostgreSQL undoes the whole operation of the caller. The repetition awards |
| `grantBundle` or `grantItem` fails | The same, with an error in the log of the caller |
| Season is final | `season_final` is thrown, the operation of the caller is undone, one log line `xp refused` at the level `error` and a report. This cannot happen while seasons keeps its conditions |
| Valkey is empty or down | No effect. Only the ranking of 016 has to be rebuilt |
| Reading fails | 503 `unavailable`. The page keeps navigation and heading, and offers another try |
| CMS is down | No effect. Accepted tracks are in PostgreSQL |

### Transition

Nothing about XP exists today. One expanding migration adds four tables, and earlier releases ignore them. The feature starts without data: sessions
that were settled before it is deployed give no XP later. If 007 is released first, tell players so, or release both together, which is the plan.

### Observability

Log lines: `xp awarded` (debug, with source and season, without the account), `level track accepted` and `level track refused` (info, with the reason), `xp refused` (error). The
simulation and the queries of 023 read totals from the tables. There is no metrics system, and this feature adds none.

### Edge cases and where they are produced

| Case | Produced by |
|---|---|
| 200 XP in one award at level 1 | `levelForXp` compares with `>=` |
| 97 350 XP and then 1000 more | The table ends at 60, the progress has no upper limit |
| 1100 XP in one award at level 1 | Step 8 goes through every level between |
| Two awards of 150 XP at the same moment | Account lock in step 2 |
| The settlement of the same session arrives twice | Step 3 |
| The same session is awarded with 50 XP and then with 60 | Step 3 throws `award_conflict` |
| A session charged at 23:59:59.999 on 31 January and settled at 00:10 on 1 February | Season and day from `occurredAt`, which is the charge |
| A tournament that ends at 00:00 on 1 February | `occurredAt` is the last millisecond before |
| XP for a season that is already final | Step 4 |
| The first session of a day is refunded and the second one settled | A refund never calls the participant |
| A level grants a booster while a session charged before is open | Booster at the instant of the charge |
| The item cannot be granted after the beads were posted | One transaction |
| A track is changed after its season began | `levelTrackInUse` |
| The XP of an achievement arrives after the account was deleted | Step 2 |
| The awards of a tournament are interrupted after half of the players | One delivery for each player |

## Test Strategy

| Layer | What is observed | Data, time and isolation |
|---|---|---|
| Unit, `apps/api` | Thresholds, amounts, bundles, checks of a track | Pure functions, no clock |
| Integration, `tests/integration` | Rows, balances, events and answers after calls of the module, also at the same time and with injected failures | Real PostgreSQL in a container, one for each file. Each test has its own accounts. The clock is an argument that the test sets. No waiting: concurrent calls are held at a barrier in a stand-in |
| Properties, in the integration suite | SC-002: 1000 generated sequences with repetitions against a simple model in the test | `fast-check` with a printed seed. Sequences are bounded to 30 awards |
| End to end, `tests/e2e` | The page and the result of a session in the browser, with axe, keyboard and phone | Accounts prepared through the modules. The failure is caused by a proxy in front of the API |

While 014 and 015 do not exist, a stand-in that records calls in a table of the test implements `grantBundle`. It is replaced by the real modules before the
feature is done, because SC-001 looks at real balances. Simulations and load tests belong to 028 and are no part of this feature.

## Project Structure

### Documentation (this feature)

```text
specs/011-progression/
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
    ├── http-api.md
    └── level-track.md
```

### Source Code (repository root)

```text
apps/api/src/modules/progression/
├── dependencies.ts        # interfaces that other modules implement
├── xp-amounts.ts          # fixed amounts for each source
├── award-xp.ts            # the entrance
├── settlement.ts          # participant of the settlement
├── tournament-awards.ts   # consumer of tournament.finalized
├── levels.ts              # thresholds, with levels.test.ts
├── level-rewards.ts       # bundles
├── default-track.ts
├── level-track.ts         # definitions of the kind level-track
├── season-xp.ts           # reading for 004, 016 and 026
├── account-participant.ts # export and deletion
├── read-progression.ts
└── routes.ts
packages/contracts/src/progression.ts
packages/database/src/migrations/0014-create-progression.ts
apps/web/src/features/progression/
├── progress-page.tsx
├── session-progress.tsx
├── level-reward.ts
├── progression-queries.ts
└── read-progression.server.ts
apps/web/src/texts/progression.ts
apps/web/src/routes/progress.tsx
tests/integration/src/progression-*.test.ts
tests/e2e/src/progression.spec.ts
```

**Structure Decision**: one module in the API and one feature directory in the web application, like the existing `health` and `game-frame`. The composition root stays
`apps/api/src/main.ts`.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | | |

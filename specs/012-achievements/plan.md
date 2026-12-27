# Implementation Plan: Achievements

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

A module `achievements` of the Platform API consumes the events about settled sessions, reached levels and finalized tournaments. A pure
function turns one cause and the present state into new values and tiers. One transaction for each account stores them and grants the rewards. The web
application shows the list on the page of rewards and on the page of a game, and names new tiers with the result of a session.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Hono, Kysely, Zod, TanStack Start and Query, all in use today. `fast-check` for properties

**Storage**: PostgreSQL, schema `platform`. Valkey is not used

**Testing**: Vitest beside the code, `tests/integration` with Testcontainers, Playwright in `tests/e2e`

**Target Platform**: The Platform API and the web application on the production server

**Project Type**: Module of the modular monolith, and a feature of the web application

**Performance Goals**: A tier is stored within 5 seconds of its settlement. The list is read within the limits for reads of the quality feature

**Constraints**: At most 30 permanent achievements and 6 others for each season. One process of the Platform API

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web),
[backend](../../.specify/memory/stack.md#backend), [data](../../.specify/memory/stack.md#data), [testing](../../.specify/memory/stack.md#testing).
Accepted: [ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0006](../../.specify/memory/adr/0006-use-valkey-only-for-ephemeral-data-that-can-be-rebuilt.md),
[ADR-0009](../../.specify/memory/adr/0009-settle-the-virtual-economy-on-the-server.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md).
[ADR-0030](../../.specify/memory/adr/0030-publish-from-the-cms-as-versioned-commands-of-the-platform.md),
[ADR-0032](../../.specify/memory/adr/0032-record-all-value-in-one-double-entry-ledger-with-two.md),
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md),
[ADR-0034](../../.specify/memory/adr/0034-use-utc-and-close-seasons-only-when-nothing-is-open.md),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md),
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md).

**Scale/Scope**: 100 players at the same time, about 2 settlements a second at the peak, at most 42 achievements for one cause at the change of a season, tournaments with up to
1000 participants

## Constitution Check

Checked against version 1.0.0, which was in force until 2026-12-27. This feature adds no process and does not depend on amendment 2.0.0 itself. The
features that it relies on for definitions and results (022, 023) do.

| Principle | Result |
|---|---|
| I. Specification First | Pass. Limits, periods and edge cases are decided in the specification |
| II. Verification Is Evidence | Pass. Tests run in the existing suites `api`, `integration`, `web` and `e2e` |
| III. Modular by Capability | Pass. One module. It uses exported functions of others, and its rules do not know HTTP or the database |
| IV. Server Authority | Pass. Progress and rewards arise only in the Platform API and are stored in PostgreSQL, each reward with a unique key |
| V. Games Are Independent and Untrusted | Pass. A game reads progress through the page and cannot send any |
| VI. Strict and Explicit TypeScript | Pass. Definitions, events and queries are parsed with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. The list is rendered on the server, progress is text, and news are announced |

The result is the same after the design.

## Design

### Rules

`rules.ts` has pure functions and constants without any import of the database. The simulation of the quality feature uses the same ones.

- `periodOf(definition, instant)` returns the key of the period that contains the instant, or nothing. A window contains its start and not its end.
- `contribution(definition, cause)` returns nothing, one to add, a value to compare, or a mark to collect. The table shows which.
- `advance(state, definitions, cause)` returns the new values and the tiers that are reached and not stored yet, in the order of the thresholds.
- `TIER_REWARDS` has 100, 300 and 1000 stitches, and one loyalty booster for gold. The XP comes from `XP_AMOUNTS` of progression, so no amount is repeated here.

| Metric | Event | Change of the value | Order matters |
|---|---|---|---|
| `settled_sessions` | `game_session.settled` | plus 1 | no |
| `best_performance` | `game_session.settled` | the larger one | no |
| `distinct_games` | `game_session.settled` | mark with the game, value is the number of marks | no |
| `active_days` | `game_session.settled` | mark with the day of the charge | no |
| `tournaments_entered` | `tournament.finalized` | plus 1 for each ranked participant | no |
| `tournaments_won` | `tournament.finalized` | plus 1 for the first place | no |
| `level_reached` | `level.reached` | the larger one | no |

The instant of a cause is the `occurredAt` of its event: the charge of a session, the last millisecond before the end of a tournament, and for a level the
instant of the cause of its XP. It decides the period, whether the achievement counts already (`counts_from`), and the season of the XP. A refund and a
cancelled tournament have no event that this module consumes.

### Processing of an event

One transaction for each event and account:

1. `lockAccount`. A deleted account ends here, and the event counts as done. A blocked one goes on.
2. Read the definitions in force and the state of this account. All writers of this state hold the lock of the account, so no other lock is needed.
3. `advance`.
4. For each new tier `grantBundle` with the source `achievement` and the key `<achievement>:<period>:<tier>`, then `awardXp` with the source `achievement_tier`, the same
   key and the amount from `XP_AMOUNTS`, both with the instant of the cause. They lock the wallet and then the progress of the season, as the
   [order of locks](../../docs/design/foundations.md#transactions) demands.
5. Write values, marks and tiers. The primary key of a tier is the last guard against a second one.

The delivery of the outbox stores its entry for the consumer in the same transaction. A failure in any step rolls everything back, and the event is
delivered again. A repeated event finds its entry and changes nothing.

XP of a tier can reach a level, which writes `level.reached` in this transaction. It is processed like any other event later, and can unlock another
tier. The chain ends, because each tier exists once and there are finitely many. The closing of a season waits for all of them.

`tournament.finalized` names up to 1000 participants. The function `accountsOf` of the consumer names them, so the
[outbox](../007-game-sessions/contracts/domain-events.md#consuming) makes one delivery for each, and steps 1 to 5 run in a transaction of their own.

### Definitions

`applyDefinition` for the kind `achievement` parses the [document](data-model.md#definition-document), and collects every reason instead of stopping at the first. It then locks the table of
definitions against other writers, so that two publications cannot exceed a limit together, and

1. for a new one checks thresholds, game, window and limits, and sets `counts_from` to the present instant,
2. for a known one refuses a change of `metric`, `gameId`, `minimumPerformance`, `period` or `thresholds`, and any later version after a withdrawal,
3. stores the document, or `withdrawn_at` if the document is `null`.

The order of versions, the repetition and the audit are checked before by the [contract for publications](../023-content-management/contracts/publications.md).

For the limit of a season, all seasonal achievements and windows whose period touches this season count, for the present season and all later ones that a new window touches. One that was
withdrawn after the start of the present season still counts in it.

A session counts for a withdrawn achievement if its settlement was before the withdrawal, also when its event is processed later. The instant at which the outbox stored the event decides, which is the one of the settlement. The same
holds for tournaments and levels.

`first-set.ts` contains the ten achievements with fixed identifiers as shipped definitions of this contract. The start of the Platform API applies each one that is missing, after the games. One that is
refused because of a missing game is tried again with the next start. The list is built at the start with the clock, so the window of Opening Week begins at the next 00:00 UTC. Once it is accepted,
it is never touched again.

### Reading

`listAchievements` joins definitions, values and tiers of one account in at most three queries. `highestTiers` serves the profile with identifier, titles and tier. Both read
PostgreSQL directly, because 42 definitions and the rows of one account are cheap. An achievement whose game is not published is left out unless a tier is
unlocked. A guest gets the same shape without values. The [contract](contracts/http-api.md) has the fields.

### Web application

`features/achievements` has the list, the card and the news. The route `/rewards` belongs to daily-rewards and shows the list as a section. The page of a game shows the
same cards with the parameter `gameId`. The filter by game on `/rewards` works on the list that is there already. The schedule for the news is `nextNewsMs` in `features/play/result-schedule.ts`, and `ResultNews` beside it asks for them. Quests (013) add
their query and their component there. TanStack Query owns the data. The bar of a card has a text such as "37 of 100" and is no only carrier of information.

The result of a session belongs to [game-integration](../006-game-integration/plan.md), which puts the parts of several features together and reads them by one shared schedule, 1, 2, 4, 6 and 9 seconds after the page knows of the settlement. This feature exports the query
for the tiers with a session as their cause, and the component `AchievementNews`. The component gets the entries as props and asks for nothing itself. It has the live region that announces each tier once, and shows nothing
without entries. A new entry marks the list as outdated. A tier that comes after the last try is in the list.

### Failures

| Failure | Behaviour |
|---|---|
| PostgreSQL is down | No event is processed. The section says that it is unavailable, at the latest after 10 seconds, and the rest of the page works |
| Valkey is empty or down | No effect. Nothing of this feature is there |
| The process stops while an event is processed | The transaction is rolled back, and the event is delivered again |
| Granting fails again and again | The outbox stops this consumer for this account and raises its alarm after ten failures. Payout and XP of the session are not affected |
| The CMS is down | Accepted achievements stay in force |

### Transition and observation

Nothing exists today, so nothing is converted. The migration only adds tables, and an earlier release works with it. Sessions that were settled before the first start of
this module do not count, because `counts_from` is later.

Each unlocked tier writes a log line of the level `info` with the achievement, the tier, the period and the event, without the account. A refused definition writes one with its reasons. The
age of the oldest waiting event is observed by the outbox.

### Edge cases

| Case in [edges.md](edges.md) | Produced by |
|---|---|
| Several tiers, exact threshold | `advance` returns every tier up to the new value |
| Repetition, rollback, simultaneous events | Entry of the delivery, one transaction, lock of the account |
| Chain through a level | A second event of the outbox |
| Season, window, before the acceptance | `periodOf` and `counts_from` with the instant of the cause |
| Limits and fixed rules | Checks of `applyDefinition` under the lock of the table |
| Withdrawal with an open session | Comparison of the settlement with `withdrawn_at` |
| Hidden game, ended window | Filter of `listAchievements` |
| Late report | `AchievementNews` without entries shows nothing, and the list is read again when it is opened |
| Deleted account | Step 1 of the processing |

## Test strategy

| Layer | What is observed | Data, time and isolation |
|---|---|---|
| Unit, `apps/api` | Return values of `rules.ts`, reasons of refused definitions, the first set | Plain objects. Instants are arguments |
| Property, `apps/api` | Same end state for shuffled and repeated causes, and never a tier without the lower ones | `fast-check` with its seed in the report |
| Integration | Rows, ledger, XP and answers of the API after events went through the real outbox | PostgreSQL in a container, a database of its own for each file. A clock that the test sets. Sessions are written by the functions of game-sessions |
| Web unit | The schedule of the news | Pure functions |
| Browser | List, news, guest, keyboard, 320 pixels, axe | Accounts and definitions through the API, a stand-in reports results as the Game Server |

Nothing waits for a fixed time. The integration tests drive the outbox with one call and then compare.

## Project Structure

### Documentation (this feature)

```text
specs/012-achievements/
├── spec.md, edges.md, scenarios.md, plan.md, tasks.md
├── research.md
├── data-model.md
├── quickstart.md
└── contracts/http-api.md
```

### Source Code (repository root)

```text
apps/api/src/
├── main.ts                      # wiring of the consumer and the routes
├── account-participants.ts, definition-modules.ts
└── modules/achievements/
    ├── rules.ts                 # metrics, periods, tiers, rewards
    ├── definition.ts            # document, checks, applyDefinition
    ├── limits.ts                # how many achievements there can be
    ├── first-set.ts             # ten achievements and their installation
    ├── store.ts                 # queries
    ├── consume-event.ts         # one event, one account, one transaction
    ├── list-achievements.ts     # list and highestTiers
    ├── account-participant.ts   # export and deletion
    ├── remove-old-progress.ts   # hourly job for the retention
    ├── routes.ts
    └── index.ts                 # what other modules may use
apps/web/src/features/achievements/
├── achievement-list.tsx, achievement-card.tsx, achievement-news.tsx, tier-reward.ts
└── achievement-queries.ts, read-achievements.server.ts
apps/web/src/features/play/result-news.tsx
apps/web/src/texts/achievements.ts
packages/contracts/src/achievements.ts
packages/database/src/migrations/0019-create-achievements.ts
tests/integration/src/achievements-{processing,periods,definitions,list,account}.test.ts
tests/e2e/src/achievements.spec.ts, result-time.spec.ts
```

**Structure Decision**: A module of the API and a feature of the web application, as the [conventions](../../docs/conventions.md) describe. No new package.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | | |

# Implementation Plan: Daily Quests

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

A module `daily-quests` of the Platform API chooses three quests with pure functions from the sessions of the last 14 days, and stores them. Progress is not added up. It is
computed again from the settled sessions of the day each time, so repetition and order cannot change it. The web application shows the quests on the page of rewards and names completed
ones with the result of a session.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Hono, Kysely, Zod, TanStack Start and Query, all in use today. `fast-check` for properties, once ADR-0036 is accepted

**Storage**: PostgreSQL, schema `platform`. Valkey is not used

**Testing**: Vitest beside the code, `tests/integration` with Testcontainers, Playwright in `tests/e2e`

**Target Platform**: The Platform API and the web application on the production server

**Project Type**: Module of the modular monolith, and a feature of the web application

**Performance Goals**: Progress is stored within 5 seconds of the settlement. The first request of a day stays within the limits for reads of the quality feature

**Constraints**: One transaction for each change. The choice must be repeatable from stored data

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web),
[backend](../../.specify/memory/stack.md#backend), [data](../../.specify/memory/stack.md#data), [testing](../../.specify/memory/stack.md#testing).
Accepted: [ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0006](../../.specify/memory/adr/0006-use-valkey-only-for-ephemeral-data-that-can-be-rebuilt.md),
[ADR-0009](../../.specify/memory/adr/0009-settle-the-virtual-economy-on-the-server.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md).
**Accepted by the owner on 2026-12-27, after this plan was written**:
[ADR-0030](../../.specify/memory/adr/0030-publish-from-the-cms-as-versioned-commands-of-the-platform.md),
[ADR-0032](../../.specify/memory/adr/0032-record-all-value-in-one-double-entry-ledger-with-two.md),
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md),
[ADR-0034](../../.specify/memory/adr/0034-use-utc-and-close-seasons-only-when-nothing-is-open.md),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md),
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md).

**Scale/Scope**: 100 players at the same time, about 2 settlements a second at the peak, usually fewer than 200 sessions for each player in 14 days

## Constitution Check

Checked against version 1.0.0, which was in force until 2026-12-27. This feature adds no process and does not depend on amendment 2.0.0 itself. The
features that it relies on for definitions and results (022, 023) do.

| Principle | Result |
|---|---|
| I. Specification First | Pass. Formulas, limits and edge cases are decided in the specification |
| II. Verification Is Evidence | Pass. Tests run in the existing suites `api`, `integration`, `web` and `e2e` |
| III. Modular by Capability | Pass. One module. It uses exported functions of others, and its rules do not know HTTP or the database |
| IV. Server Authority | Pass. Choice, progress and rewards arise only in the Platform API and are stored in PostgreSQL |
| V. Games Are Independent and Untrusted | Pass. A game reads quests through the page and cannot change them |
| VI. Strict and Explicit TypeScript | Pass. Requests, templates and events are parsed with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. The quests are rendered on the server, progress is text, and the replacement has a dialog for the keyboard |

The result is the same after the design.

## Design

### Rules

`rules.ts` and `choice.ts` have pure functions and constants. The simulation of the quality feature uses the same ones.

- `habits(sessions)` returns `s`, `m`, the number and median for each game, and the instant at which each game was played last. The median is the element at `floor((n − 1) / 2)` of the sorted values, and `s` is at most 8.
- `target(kind, difficulty, habits, game)` applies the table of FR-005: multiply, divide once, round down to the step, then keep within the limits.
- `choose(input)` returns three quests. For easy, medium and hard in this order, it lists the possible kinds in the order of the table in FR-004, removes those already chosen, and picks one. An empty
  list gives the quest of the fixed trio.
- `chooseOne(input, difficulty, usedKinds, salt)` does the same for a replacement and an exchange.
- `progress(quest, sessions)` returns the progress, limited to the target, and the first session, in the order of the charges, with which the target was reached.

Chance comes from SHA-256 of `<account>|<day>|<difficulty>|<purpose>`, where the purpose is `kind`, `game`, `replace-kind`, `replace-game`, `exchange-kind` or `exchange-game`. The first 48 bits, modulo the number of possibilities, choose one. The deviation from equal
chances is below one in ten billion.

### Creation

`ensureDay(tx, account, day)` runs with the account locked:

1. If the row of the day exists, return its quests.
2. Read `publishedGames`. If there is none, return nothing and store nothing.
3. Read `settledSessions` from 14 days before the day until its start, and the kinds that are switched on.
4. With fewer than 5 sessions use the fixed trio, otherwise `choose`.
5. Insert the row of the day and three quests, with the start of the day as `counts_from`.

The primary key of the day prevents a second set, also without the lock.

### Progress

`advanceDay(tx, account, day)` reads the settled sessions charged on this day and applies `progress` to each open quest. If a target is reached, it calls `grantBundle` with the source `quest` and the quest as the key, then `awardXp` with the same
source and key and the amount from `XP_AMOUNTS` of progression, both with the charge of the completing session as the instant. Then it writes the progress and the completion. A completed quest is never looked at again.

Computing from all sessions of the day replaces a table of counted sessions. The duration of a session limits their number, and an index of game-sessions serves the query.

### Who calls it

| Cause | Transaction |
|---|---|
| Event `game_session.settled` | `lockAccount`, end if deleted, then `ensureDay` and `advanceDay` for the day of the charge |
| `GET /v1/quests` | `requireActiveAccount`, `ensureDay` and `advanceDay` for today, then the exchange of quests whose game is not published |
| `POST /v1/quests/{id}/replace` | `requireActiveAccount`, `advanceDay`, then the replacement |

Order of locks: account, wallet, season progress, own rows. All writers of own rows hold the lock of the account, so these can be read before without a lock. A session settled during the processing waits for the account and is seen by
its own event.

A `GET` that stores something is unusual. It is repeatable, moves no value that would not be granted anyway, and only the player causes it.

A session of yesterday that is settled today has an event of its own, which advances yesterday. If nobody opened the quests yesterday, the event creates them with the history before yesterday.

### Replacement and exchange

1. Known `Idempotency-Key` of this day: return the stored result, or `idempotency_conflict` for another quest.
2. The quest must belong to the player, be of today and be open. `advanceDay` ran before, so a quest that a settled session completes is completed, and the replacement is refused. This is committed.
3. The replacement of the day must be unused.
4. `chooseOne` without the kinds of the three current quests. Without a possible kind, refuse with `no_other_quest` and store nothing.
5. Mark the old quest `replaced`, insert the new one with `counts_from` one millisecond after now, and note the key.

The exchange uses the steps 4 and 5 without the key and the note, marks `exchanged`, and takes the quest of the fixed trio if there is no kind.

### Templates

`applyDefinition` for the kind `quest-template` parses the [document](data-model.md#definition-document), collects every reason, and stores texts and switch. The table is locked against other writers while it counts the kinds that stay on. A kind without a row counts as on, because the first start
applies the six documents one after the other.
`default-templates.ts` has the six documents with fixed identifiers. They are shipped definitions of the [contract for publications](../023-content-management/contracts/publications.md), so the first start applies them and the content management
can take them over. It also has the texts of the fixed trio. Conditions, targets and rewards are in no document, so unknown fields are refused.

### Web application

`features/daily-quests` has the section with three cards, the dialog and the news. The route `/rewards` belongs to daily-rewards, and the lobby shows the same section in short form. The API sends kind, target, game, reason and the text in the language of the request, with its placeholders. The page puts the formatted numbers and
the title of the game into the text.

The page counts down to `endsAt` with the difference to `serverTime`. At the end, or when a request says that the day is over, it reads the quests again. The replacement needs a confirmation that names the lost progress.

The result of a session belongs to [game-integration](../006-game-integration/plan.md), which puts the parts of several features together and reads them by one shared schedule, 1, 2, 4, 6 and 9 seconds after the settlement. This feature exports the query
for the quests that a session completed, and the component `QuestNews`. The component gets the quests as props and asks for nothing itself. It has the live region that announces each quest once, and shows nothing without
quests. A new entry marks the quests of the day as outdated.

### Failures

| Failure | Behaviour |
|---|---|
| PostgreSQL is down | The section says that it is unavailable. Events wait |
| Valkey is empty or down | No effect. Nothing of this feature is there |
| The process stops in a transaction | It is rolled back. The event is delivered again, or the browser repeats the request with the same key |
| Granting fails again and again | The outbox raises its alarm. `GET` answers 503 for this player, because it cannot complete the quest either |
| The CMS is down | Accepted or built-in texts stay |

### Transition and observation

Nothing exists today. The migration only adds tables. On the first day after the release, every player gets quests with the next request or session, and the sessions of the 14 days before already count for the choice.

Log lines of the level `info` name creation, completion, replacement and exchange with kind, difficulty and target, without the account. The shares of completed quests for each difficulty, which the specification
wants to see after four weeks, come from a query over the stored 35 days.

### Edge cases

| Case in [edges.md](edges.md) | Produced by |
|---|---|
| Many first requests, late first session | Lock of the account, primary key of the day, `ensureDay` for the day of the charge |
| Medians, limits, 4 and 5 sessions | `habits` and `target` |
| One game, no played game | Possible kinds, then the fixed trio |
| Hidden game | Exchange in `GET` |
| One session for all quests, late session | `advanceDay` for the day of the charge |
| Failed reward | One transaction |
| Repeated, simultaneous and impossible replacement | Steps 1, 2 and 4 of the replacement |
| Replacement with an open session | `counts_from` |
| Late report | `QuestNews` without quests shows nothing, and the section is read again when it is opened |
| Report that waits for 36 days | The hourly removal removes nothing while `hasPendingEvents` is true |
| First start with six templates | A kind without a row counts as on |

## Test strategy

| Layer | What is observed | Data, time and isolation |
|---|---|---|
| Unit, `apps/api` | Every cell of the target table, medians, possible kinds, choice of games, reasons of refused templates | Plain objects. Day and instants are arguments |
| Property, `apps/api` | Valid and equal results for generated histories, at most 10 sessions for each quest | `fast-check` with its seed in the report |
| Integration | Rows, ledger, XP and answers of the API, with 20 requests at the same time | PostgreSQL in a container, a database of its own for each file. A clock that the test sets over midnight. Sessions are written by the functions of game-sessions |
| Web unit | Countdown, texts with values, news for quests as props, announced once | Fake timers and fake answers |
| Browser | Section, replacement with the keyboard, guest, news, 320 pixels, axe | Accounts through the API, a stand-in reports results as the Game Server |

## Project Structure

### Documentation (this feature)

```text
specs/013-daily-quests/
├── spec.md, edges.md, scenarios.md, plan.md, tasks.md
├── research.md
├── data-model.md
├── quickstart.md
└── contracts/http-api.md
```

### Source Code (repository root)

```text
apps/api/src/
├── main.ts                      # wiring of the consumer, the participant and the routes
└── modules/daily-quests/
    ├── rules.ts                 # fixed trio, progress, rewards
    ├── choice.ts                # habits, targets, choice of kinds and games
    ├── template.ts              # document, checks, applyDefinition
    ├── default-templates.ts
    ├── store.ts                 # queries
    ├── quest-day.ts             # ensureDay, advanceDay, exchange
    ├── replace-quest.ts
    ├── consume-event.ts
    ├── account-participant.ts   # export and deletion
    ├── remove-old-days.ts       # hourly removal
    ├── routes.ts
    └── index.ts                 # what other modules may use
apps/web/src/features/daily-quests/
├── quest-section.tsx, quest-card.tsx, replace-dialog.tsx, quest-news.tsx
├── queries.ts, read-quests.server.ts, replace-quest.ts, quest-text.ts, countdown.ts
apps/web/src/features/play/result-news.tsx      # reads the news after a settlement
apps/web/src/features/lobby/daily-block.tsx     # the quests in the lobby
apps/web/src/texts/daily-quests.ts
packages/contracts/src/daily-quests.ts
packages/database/src/migrations/0020-create-daily-quests.ts
tests/integration/src/daily-quests-{day,progress,choice,replacement,midnight,templates,account}.test.ts
tests/e2e/src/daily-quests.spec.ts, daily-quests-replacement.spec.ts
```

**Structure Decision**: A module of the API and a feature of the web application, as the [conventions](../../docs/conventions.md) describe. No new package.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | | |

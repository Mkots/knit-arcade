# Implementation Plan: Loyalty

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

> **State**: built. What waits for other features is at the end of [tasks.md](tasks.md).

## Summary

A module `loyalty` in the Platform API turns causes into grants of stitches. The settlement of a session calls it as a participant, and the report of a
finalized tournament reaches it as an event. Each grant is a row with its inputs and one posting in the ledger. Grants from the first minutes of a season are paid
with a factor of 1000 and corrected by a small loop after the season before was finalized. A page of the web application explains the grants.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Hono, Kysely, Zod, React with TanStack Start, Router and Query. No new dependency in production. `fast-check` in tests, as ADR-0036 decides

**Storage**: PostgreSQL, schema `platform`. Nothing in Valkey

**Testing**: Vitest for unit and integration with Testcontainers, Playwright with axe in the projects `desktop` and `phone`

**Target Platform**: The existing container of the API and of the web application

**Project Type**: A module of the modular monolith and a page

**Performance Goals**: At most 6 statements in a settlement. 1000 provisional grants are corrected in less than 60 seconds

**Constraints**: One transaction with the settlement. Integers only. No Valkey, no network in a transaction

**Scale/Scope**: About one settlement a second, 10 000 players, some 100 grants of a player a week

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web),
[backend](../../.specify/memory/stack.md#backend), [data](../../.specify/memory/stack.md#data), [testing](../../.specify/memory/stack.md#testing).
Accepted: [ADR-0003](../../.specify/memory/adr/0003-render-the-web-application-with-tanstack-start.md),
[ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0009](../../.specify/memory/adr/0009-settle-the-virtual-economy-on-the-server.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md).
**Accepted by the owner on 2026-12-27, after this plan was written**:
[ADR-0031](../../.specify/memory/adr/0031-keep-accounts-in-the-platform-api-and-their-sessions-in-a.md),
[ADR-0032](../../.specify/memory/adr/0032-record-all-value-in-one-double-entry-ledger-with-two.md),
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md),
[ADR-0034](../../.specify/memory/adr/0034-use-utc-and-close-seasons-only-when-nothing-is-open.md),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md),
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md)

## Constitution Check

Checked against version 1.0.0, which was in force until 2026-12-27. This feature needs nothing of amendment 2.0.0. It can only be used in production together with
007-game-sessions and 022-game-server, which need it.

| Principle | Result | How |
|---|---|---|
| I. Specification First | passes | Each requirement has an ID, a task for code and one for a test |
| II. Verification Is Evidence | passes | Money paths are tested with a real PostgreSQL. No report exists yet |
| III. Modular by Capability | passes | One module. It imports the exported functions of 003, 008, 011, 014 and 026, and nobody imports it except the composition root |
| IV. Server Authority | passes | The browser only reads. Grants are atomic with their cause, have unique keys and a posting in the ledger |
| V. Games Are Independent and Untrusted | passes | No contact with a game |
| VI. Strict and Explicit TypeScript | passes | Events and answers are checked with Zod |
| VII. Accessible, Server-Rendered Interfaces | passes | The page renders on the server, its sections fail alone, and it works with a keyboard and on a phone |

## Design

### Parts

| File in `apps/api/src/modules/loyalty` | Purpose |
|---|---|
| `calculate.ts` | Pure: base amounts, which factor applies to which cause, `floor`. Exported for the simulation of 028-platform-quality |
| `causes.ts` | Pure: a settled session and a finalized tournament become a closed list of causes. Nothing else can become one |
| `factors.ts` | Reads multiplier and booster at the instant of the cause |
| `grant.ts` | `grantStitches(tx, cause)`: one row and one posting, or the row that exists already |
| `settlement.ts` | `SettlementParticipant` of 007 with the name `loyalty` |
| `tournament-consumer.ts` | Consumer of `tournament.finalized` |
| `season-consumer.ts`, `correct.ts` | Consumer of `season.finalized`, and the loop that corrects |
| `overview.ts`, `list.ts`, `routes.ts` | Answers of the [HTTP contract](./contracts/http-api.md) |
| `account.ts` | `AccountParticipant` of 003 |

### Calculation

| Cause | Base | Season multiplier | Loyalty booster | Instant for both |
|---|---|---|---|---|
| `session` | spend | yes | yes | charge |
| `active_day` | 50 | yes | no, recorded as 1000 | charge |
| `tournament_entry` | entry | yes | no, recorded as 1000 | `occurredAt` of the event, the last millisecond before the end |

`amount = floor(base × multiplier × booster / 1 000 000)`. The largest product is `200 × 1500 × 1500`, far below the largest safe integer. While the
multiplier is not final, the row has `multiplier = 1000` and `provisional = true`. The smallest base is 10 and the smallest factor 1000, so an amount is never 0.

### Settlement

007 opens the transaction, locks account, session and wallet, posts the payout and calls the participant with `gameSessionId`, `accountId`, `chargedAt` and `spend`, which has no
returned continues. The participant:

1. reads `loyaltyMultiplier(tx, accountId, seasonOf(chargedAt))` and `effectiveBooster(tx, accountId, "loyalty", chargedAt)`,
2. inserts the grant `session` with `on conflict do nothing`, and posts it if the row is new,
3. does the same for `active_day` with the day of the charge as identifier, so the first settlement of this day wins,
4. returns `{ stitches, activeDayStitches, provisional }`, whose form is in the [contract](./contracts/http-api.md#part-of-a-session). 007 stores this answer as `effects.loyalty` and shows it with the result.

An error anywhere rolls the whole settlement back, and the report is repeated. That is the result of "Settlement fails after the stitches were posted". A repeated settlement
finds the rows and returns them. A refund never calls the participant, so "First session of a day is refunded and the second one is settled" needs no code of its own. For "Unused
continue of 25 with a stake of 50" the spend is 50.

### Tournament

`tournament.finalized` lists all paid entries with account and amount. The consumer `loyalty.tournament` offers `accountsOf(event)`, so the [outbox](../007-game-sessions/contracts/domain-events.md) makes one delivery for each account, in a
transaction of its own that also records the consumption. The delivery calls `lockAccount` first. If the answer is `closed`, the account was deleted and the delivery ends without a grant. Otherwise it calls `lockWallets` for this account,
then reads the multiplier and grants the entry. An entry without an
attempt is in the list and gets its grant. A second delivery at the same time waits for the account and then finds the unique key of the grant. A cancelled tournament has no such event.

### Correction

`loyaltyMultiplier` holds a shared lock on the row of the season before while that season is not finalized. The finalization takes the same row exclusively as its last step. So a
settlement at that moment either commits first, and its provisional row is visible to the correction, or it waits a moment and sees the final value.

1. The consumer of `season.finalized` inserts `loyalty_correction_run` for the season after the finalized one. Nothing more, so the event is done in one short transaction.
2. The loop wakes after this, at the start of the process and every 60 seconds. For an unfinished run it takes the next account with a provisional grant of this season.
3. One transaction for each account: lock the account with `lockAccount`, then its wallet with `lockWallets`, select its provisional grants `for update`, read the final multiplier, calculate each amount again, post each
   difference above 0 with the key `loyalty:correction:<grantId>`, and set `provisional = false`, `final_multiplier` and `correction`.
4. Without a remaining account the run gets `completed_at`.

"Correction stops after the first of three players" continues at step 2, because the first account has no provisional grant any more. With a final multiplier of 1000 the difference is 0, so
nothing is posted. A deleted account has no rows. A grant for this season that is made later sees the final multiplier, so a completed run stays complete.

### Lock order

Account, session, wallet, then the row of the season and the rows of this module. A grant after an event and a correction start with `lockAccount` and then `lockWallets`, before the shared lock on the season and before any row of this module. In a settlement, 007 has locked both already. No transaction of this feature concerns two accounts. This is the order of the
[foundations](../../docs/design/foundations.md#transactions).

### Page

`/loyalty`, linked from `/wallet` of 008 and not part of the navigation. Overview, forecast and list are sections of the shared shell with their own query and state. The stitches come from the query of 008 and the booster with its end from that of
014, so each of them has one owner in the client. The overview answers the forecast as `available` or `unavailable`, so "Level cannot be read" only affects this part. "Level 60 in the running season" follows from
`multiplierOfLevel(level)` and the largest value of 026. The list uses the identifier of the last grant as cursor. New grants have higher ones, so the second page is not affected by them. Texts are in the catalog of 025.

### Failures

| Failure | Behaviour |
|---|---|
| PostgreSQL is down | No settlement, no grant, 503 `unavailable`. The report of the session is repeated by the Game Server |
| Valkey is down or empty | No effect. This feature does not use it |
| The process stops in a grant or a correction | PostgreSQL rolls back, and the repetition finds the state before |
| The consumer fails | The outbox repeats it with pauses and raises its alarm. The prizes are not affected |
| The closing of the season is blocked | Grants stay provisional and are corrected later |

### Transition and observability

No data exists today, so the migration only adds tables. The module logs `loyalty granted` with cause, amount and `provisional` at level `debug`, and `loyalty corrected` with the season, the
number of grants and the sum at `info`. A run that is not completed 5 minutes after the finalization is logged once as `error` and reported to the error tracking. No log contains a nickname or an address.

### Test strategy

| Layer | What is observed | Data, time, isolation |
|---|---|---|
| Unit, `apps/api` | Amounts, factors for each cause, causes. Properties: never negative, never falling with the spend, provisional amount plus correction equals the final amount | Generated values. No clock |
| Integration, `tests/integration` | Rows, ledger and balances after settlements, events, crashes and simultaneous calls. HTTP answers through `createApp` | Own PostgreSQL for each file, accounts created by the test. The clock is an argument. Boosters and season results are created through the functions of their modules, or by stand-ins of the same interface until those exist |
| End to end, `tests/e2e` | The page with real data in both projects, keyboard, axe, 320 pixels | Accounts and grants are put into the database of the suite. For loading and errors, the browser holds or replaces the answer of `/api/v1/loyalty` |

A crash is simulated by a participant that throws after the posting, and by a loop that is stopped after one account.

## Project Structure

### Documentation (this feature)

```text
specs/009-loyalty/
├── spec.md, edges.md, scenarios.md, checklists/requirements.md
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/http-api.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/api/src/modules/loyalty/                     # calculation, grants, correction, routes
apps/web/src/routes/loyalty.tsx                   # route of the page
apps/web/src/features/loyalty/                    # overview, forecast, list, rules
apps/web/src/texts/en/loyalty.ts                  # texts in the catalog of 025
packages/contracts/src/loyalty.ts                 # Zod schemas of the HTTP contract
packages/database/src/migrations/<next>-loyalty.ts
tests/integration/src/loyalty-*.test.ts
tests/e2e/src/loyalty-page.spec.ts
```

**Structure Decision**: one module by capability, as in ADR-0004. The suites exist already, so `specknit.toml` does not change.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| None | | |

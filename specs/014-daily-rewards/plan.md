# Implementation Plan: Daily Rewards

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

One module of the Platform API owns the calendar, the reward bundles and the boosters. The rewards of days are pure functions. The lock of the account puts all grants of a
player in order, unique keys prevent a second one, and a booster is an interval that needs no job. The web application shows the calendar on `/rewards`.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Hono, Kysely, Zod, TanStack Start and Query, all present. `fast-check` for properties, proposed

**Storage**: PostgreSQL, schema `platform`. No Valkey

**Testing**: Vitest, Testcontainers, Playwright with Chromium

**Target Platform**: The production server of [002](../002-production-infrastructure/plan.md), and browsers on phones and desktops

**Project Type**: Module of the modular monolith, and a page of the web application

**Performance Goals**: Those of 028 platform quality for reads and settlements. `effectiveBooster` and `grantBundle` add at most five statements each to a settlement

**Constraints**: No own transaction inside of `grantBundle` and `effectiveBooster`. No amount outside of the code

**Stack and decisions**: [backend](../../.specify/memory/stack.md#backend), [data](../../.specify/memory/stack.md#data), [web](../../.specify/memory/stack.md#web),
[testing](../../.specify/memory/stack.md#testing), [proposed](../../.specify/memory/stack.md#proposed).
Accepted: [ADR-0003](../../.specify/memory/adr/0003-render-the-web-application-with-tanstack-start.md),
[ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0009](../../.specify/memory/adr/0009-settle-the-virtual-economy-on-the-server.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0020](../../.specify/memory/adr/0020-expand-the-schema-first-and-migrate-in-a-one-off-container.md).
**Proposed, needs acceptance by the owner before implementation**:
[ADR-0030](../../.specify/memory/adr/0030-publish-from-the-cms-as-versioned-commands-of-the-platform.md) for the theme,
[ADR-0031](../../.specify/memory/adr/0031-keep-accounts-in-the-platform-api-and-their-sessions-in-a.md) for accounts,
[ADR-0032](../../.specify/memory/adr/0032-record-all-value-in-one-double-entry-ledger-with-two.md) for the ledger,
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md) for participants,
[ADR-0034](../../.specify/memory/adr/0034-use-utc-and-close-seasons-only-when-nothing-is-open.md) for the boundaries in UTC,
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md) for properties,
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md) for texts.

**Scale/Scope**: 4 tables, 4 routes, 3 functions for other modules, 1 page section, 1 display of boosters. At most 31 records of days for each player and month

## Constitution Check

Checked against the text in force, version 1.0.0, before and after the design. This feature itself needs nothing of the proposed amendment 2.0.0. The definition of a theme comes from
the CMS of 023, which does.

| Principle | Result |
|---|---|
| I. Specification First | Pass. Specification, edge cases and plan precede the code |
| II. Verification Is Evidence | Pass. Every requirement has a test, and nothing here has run yet |
| III. Modular by Capability | Pass. One module, dependencies are arguments, no route logic in the rules |
| IV. Server Authority | Pass. Day, price, state and booster are decided by the Platform API. PostgreSQL is the only store. A grant is atomic, has a key and is recorded |
| V. Games Are Independent and Untrusted | Not concerned. No game asks for a reward or a booster |
| VI. Strict and Explicit TypeScript | Pass. Requests, definitions and rows with JSON are validated with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. A direct visit is rendered on the server, states are words, and TanStack Query owns the answer |

## Design

Tables and states are in the [data model](data-model.md), interfaces in the contracts for the [browser](contracts/http-api.md), the [other modules](contracts/reward-functions.md)
and the [CMS](contracts/calendar-definition.md).

### Module

`createDailyRewards({ clock, mediaUrl, requireActiveAccount, lockAccount, lockWallets, post, balances, grantItem })` gets everything it needs. The composition root passes the results on
to 009, 011, 012 and 013. The module imports none of them, so there is no circle: progression depends on rewards, rewards on shop and wallet.

| File | Content |
|---|---|
| `rules.ts` | Pure: `rewardOfDay`, `priceOfDay`, `nextBooster`, `stateOfDay`, allowed content of each source |
| `boosters.ts` | Appending a booster, `effectiveBooster`, active boosters |
| `bundles.ts` | `grantBundle` |
| `calendar.ts` | The month of a player, claim, buy-back |
| `themes.ts` | `applyDefinition` for `calendar`, theme of a month |
| `account-participant.ts` | Export and deletion |
| `routes.ts` | HTTP |

### Claim

One transaction:

1. `requireActiveAccount` locks the account and returns the instant of the registration. A blocked account ends here.
2. Read the clock. Everything after uses this instant, so a request that waited over midnight belongs to the new day.
3. Look for `calendar_day` with this account and operation key. The same day and way: return the stored result, also when the day has ended. Another one: `idempotency_conflict`.
4. Look for the day itself. A record means `already_received`.
5. The day is not the current one: `day_not_available`.
6. `grantBundle` with source `calendar` and the key of the day, then insert `calendar_day`.

Two tabs meet at step 1. The second one continues after the commit of the first and finds the record in step 4. The primary key and the source key protect the same rule
if the code has a defect.

### Buying back

The same steps, with two differences. Step 5 accepts a day of the current month that is before the current day and not before the day of the registration. The current month follows from the instant
of step 2, so from 00:00 of the next month on no day of the old one passes. Step 6 first posts the price as `calendar_buyback` with the key `calendar:<account>:<day>:price` and the reference `day`, and only then
grants the bundle. The wallet therefore compares the price with the balance before the reward, and a missing stitch ends the transaction with `insufficient_balance` before anything is stored.
Of two buy-backs at the same time the second one sees the balance that the first one left.

### Granting a bundle

1. `lockAccount`. If it is `closed`, return `nothing_granted`. A block does not matter. Then `lockWallets`, because the content decides later what is posted.
2. Look for the source key of this account and source. The same content: return the stored result. Other content: throw.
3. Check the content against the source. Throw if it is not allowed.
4. Post beads as `level_reward` with the key `bundle:<account>:<source>:<sourceKey>:beads`, and stitches as `reward_bundle` with `…:stitches`. The reference is `day` for the calendar, and otherwise `grant` with the identifier of the grant. A part of 0 is not posted, so a bundle with only a booster has no entry in the ledger.
5. `grantItem` for each item. It relies on the locks of step 1 and takes none itself. It gets the source and the key `<sourceKey>:<position>`. It posts a compensation itself.
6. Insert `reward_grant`, then append the boosters.

The function never opens or commits a transaction. An error in the last step therefore undoes the first one together with the cause.

**Lock order**: account, wallet, everything else, as in the [foundations](../../docs/design/foundations.md#transactions). In a settlement the account is locked already. A consumer
of events locks the account before its own rows.

### Boosters

Appending reads the largest `ends_at` of the kind under the lock of the account, and inserts `[max(now, that end), + 24 hours)`. At the exact end both are equal, so there is
neither a gap nor an overlap. Two grants at the same time are ordered by the lock. A season has no part in this.

`effectiveBooster` asks whether an interval contains the instant. A grant reads the clock after the lock, and a charge does the same in 007. A booster that is committed after a
charge therefore never starts before it, and the answer for the charge does not change until the settlement.

The clock of the server may be corrected backwards by a moment. The larger one of both values still keeps the intervals apart.

### Theme

`applyDefinition` checks the document with a strict schema, so an unknown field is a refusal with its path. The unique month decides between two documents. The order of
versions, the repetition and the audit are done by 023 before. The calendar reads the theme of its month with each request, picks the texts by the
parameter `locale` with the fallback to English, and builds the address of each picture from `mediaUrl` and its path. The web application passes the language of the page. Without one the answer has null, and the page takes its texts and picture from the catalog and the
files of the web application. The default picture is an asset that has to be made: one original picture in the format 16:6, and nothing else is needed.

### Page

- The route `/rewards` has sections: calendar (this feature), quests (013), achievements (012). Each one fails alone. The route file is created by the first of them.
- A direct visit is rendered on the server with the answer of the API. A navigation inside of the application loads it in the browser and shows the placeholder of 025.
- A guest gets an explanation and links to the sign-in and the registration, without a request for a calendar.
- The days are a list in order. On a phone they have two columns, from 768 pixels on seven. Each has date, reward, state in words, and a button only if there is something to do.
- The dialog of a buy-back is the one of 025. It names price, reward and balance. With too few stitches it says how many are missing and has no button to confirm.
- One press of a button creates one operation key, and the page keeps it until there is an answer. After a success it loads calendar, boosters and wallet again.
- At `dayEndsAt`, measured from `now` of the answer, the page loads the calendar again. If a claim is refused with `day_not_available`, it does the same and says that a new day has started.
- `BoosterStatus` shows kind and end, and is used by this page and by the account area of 025.

### Failure

| Event | Result |
|---|---|
| The process stops in a transaction | PostgreSQL rolls back. The page repeats with the same key |
| PostgreSQL is down | 503 `unavailable`. The section offers to try again, the rest of the page stays |
| Valkey is down or empty | No effect, this feature does not use it |
| The CMS is down | No effect. The accepted theme stays in force |
| The answer is lost after the commit | The repetition finds the record and returns the first result |

### Edge cases and where they are solved

| Case | Solved by |
|---|---|
| Ask for the reward of 29 February 2027 | The schema of the path only accepts dates that exist |
| Claim the 9th one millisecond after the 9th has ended | Claim, steps 2 and 5 |
| Claim the same day from two tabs at the same time | Claim, steps 1 and 4 |
| Repeat a claim with the same key after midnight | Claim, step 3 before step 5 |
| Register on 31 January at 23:00 UTC | Buying back, comparison with the registration |
| Buy back 31 January on 1 February at 00:00 UTC | Buying back, current month of step 2 |
| Buy back day 7 with 335 stitches | Buying back, price before reward |
| Buy back two days at the same time with stitches for only one | Lock of the account, and the check of the wallet |
| Grant a bundle with only a booster | Granting, step 4 |
| Grant the same source key with other content | Granting, step 2 |
| Grant a bundle for a player who was blocked during a session | Granting, step 1 |
| Grant an XP booster at the exact end of the active one | Boosters, larger one of both values |
| Grant two XP boosters at the same time | Boosters, lock of the account |
| Grant a loyalty booster after the charge and before the settlement | Boosters, clock after the lock |
| Grant the bundle of a quest after the account was deleted | Granting, step 1 |

### Transition

There is no data to migrate. The migration only adds tables, so an earlier release keeps working. The calendar works for existing accounts at once. If it is released in the middle of a month,
players may buy back days from before the release, because only their registration counts.

### Observability

One log entry of level `info` for each claim, buy-back and grant, with the request or event, source, stitches and number of boosters, without the account. A refused bundle is an
`error`, because it is a defect. The amounts in the economy are read from the ledger by kind.

## Test strategy

| Layer | Observed | Data and time |
|---|---|---|
| Unit, `apps/api/src/modules/daily-rewards` | Rewards, prices and states of all 31 days. Properties of the order of boosters, 100 for each run, with a printed seed | Pure values |
| Integration, `tests/integration/src/daily-rewards` | HTTP answers, rows and ledger after claims, buy-backs, grants, themes, export and deletion | Real PostgreSQL in a container. Each test has its own account. The module gets a clock that the test sets, and the real modules of accounts, wallet and shop |
| Concurrency, in the same suite | 50 requests at once with a pool of 20 connections. Exactly one success, one debit, one grant | The test waits for all answers, never for a time |
| End to end, `tests/e2e` | Claim against the real API with today's date. States, dialog, keyboard, small screen, failure and theme with an answer of the API that the test replaces in the browser | Replaced answers are checked against the schema of the contract, so they cannot drift |
| Simulation, 028 | Effect of calendar and boosters on the economy | Not part of this feature. It calls the exported rules |

## Project Structure

### Documentation (this feature)

```text
specs/014-daily-rewards/
├── spec.md, edges.md, scenarios.md
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/
│   ├── http-api.md
│   ├── reward-functions.md
│   └── calendar-definition.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/contracts/src/daily-rewards.ts
packages/database/src/migrations/<next>-daily-rewards.ts
apps/api/src/modules/daily-rewards/
├── index.ts, rules.ts, boosters.ts, bundles.ts
├── calendar.ts, themes.ts, account-participant.ts, routes.ts
└── rules.test.ts
apps/web/src/routes/rewards.tsx
apps/web/src/features/calendar/
├── calendar-section.tsx, calendar-day.tsx, buy-back-dialog.tsx
└── calendar-queries.ts
apps/web/src/texts/rewards.ts, apps/web/src/texts/errors.ts
apps/web/src/features/boosters/booster-status.tsx
tests/integration/src/daily-rewards/
├── setup.ts, claims.test.ts, buy-back.test.ts, bundles.test.ts
└── bundle-sources.test.ts, boosters.test.ts, effective-booster.test.ts, themes.test.ts, account.test.ts
tests/e2e/src/
└── rewards.spec.ts, rewards-boosters.spec.ts, rewards-buy-back.spec.ts, rewards-theme.spec.ts
```

**Structure Decision**: One module, because calendar, bundles and boosters share their tables and their lock. The other features only use what its `index.ts` exports.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | | |

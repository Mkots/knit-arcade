# Implementation Plan: Game Sessions

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

The Platform API charges a stake and creates a session in one transaction, and gives the browser a signed ticket for the Game Server. The Game Server reports start,
lease, result and failure. Each session ends in one transaction under a lock, either settled with everything it is worth, or refunded. What follows without having to be in
this transaction comes from an outbox, which this feature provides for all modules.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Hono, Zod, Kysely, React, TanStack Query. `node:crypto` for tickets. `fast-check` for one test, not approved yet

**Storage**: PostgreSQL, schema `platform`. Nothing in Valkey

**Testing**: Vitest for units and integration with Testcontainers, Playwright on `desktop` and `phone`

**Target Platform**: Linux server, and current browsers

**Project Type**: Capability of the modular monolith, one shared package, pages of the web application

**Performance Goals**: The settled result within 3 seconds after the end of a game. 30 starts at the same instant without an error. 028 measures the load

**Constraints**: At most 120 open paid sessions. One process of the Platform API. No network request inside of a transaction

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web), [backend](../../.specify/memory/stack.md#backend),
[data](../../.specify/memory/stack.md#data), [testing](../../.specify/memory/stack.md#testing), [production](../../.specify/memory/stack.md#production),
[proposed](../../.specify/memory/stack.md#proposed).
Accepted: [ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0009](../../.specify/memory/adr/0009-settle-the-virtual-economy-on-the-server.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0020](../../.specify/memory/adr/0020-expand-the-schema-first-and-migrate-in-a-one-off-container.md),
[ADR-0022](../../.specify/memory/adr/0022-track-errors-with-rustrak.md),
[ADR-0023](../../.specify/memory/adr/0023-keep-the-credentials-of-production-in-the-environment-of-pier.md).
**Proposed, needs acceptance by the owner before implementation**:
[ADR-0026](../../.specify/memory/adr/0026-run-game-rules-in-one-separate-game-server-with-a-worker-for.md),
[ADR-0027](../../.specify/memory/adr/0027-relay-the-traffic-of-games-through-the-page-of-the-platform.md),
[ADR-0028](../../.specify/memory/adr/0028-authorize-game-sessions-with-signed-tickets-and-settle-them.md),
[ADR-0032](../../.specify/memory/adr/0032-record-all-value-in-one-double-entry-ledger-with-two.md),
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md),
[ADR-0034](../../.specify/memory/adr/0034-use-utc-and-close-seasons-only-when-nothing-is-open.md),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md),
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md).

**Scale/Scope**: 100 people playing, 120 open paid sessions, about 12 renewals a second, 5 tables, 4 contracts

## Constitution Check

| Principle | Result |
|---|---|
| I. Specification First | Pass. Contracts, cases and tasks precede the code |
| II. Verification Is Evidence | Pass. The new package gets a source of its own in `specknit.toml`. No test runs against an invented result |
| III. Modular by Capability | Needs the proposed amendment 2.0.0. Version 1.0.0 demands one deployable backend, and a session needs the Game Server of 022. The parts of this feature stay inside the monolith. The package for tickets serves two processes that exist with 022 |
| IV. Server Authority | Pass, in both versions. The value is computed by the Platform API, in one transaction, with a key for each posting. Valkey is not used |
| V. Games Are Independent and Untrusted | Pass. No game gets a ticket, and no message of a game reaches a report |
| VI. Strict and Explicit TypeScript | Pass. Requests, reports, tickets, settings and payloads are validated with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. The pages for results and history are rendered on the server and work with the keyboard and at 320 pixels |

Checked again after the design: no change. The implementation MUST NOT start before the owner accepted the amendment and the proposed records.

## Design

The tables are in [data-model.md](./data-model.md), the interfaces in [contracts/](./contracts/).

### Modules

`apps/api/src/modules/game-sessions` has the rules as pure functions, one file for each operation, the two sets of routes, and an `index.ts` with `settledSessionCount`,
`hasOpenSessions`, `settledSessions`, `sessionsForAdmin` and the interfaces `SessionStartGuard` and `SettlementParticipant`. `apps/api/src/modules/outbox` has `publish`, the delivery and
`hasPendingEvents`, and knows no event by name. The composition root in `apps/api/src/main.ts` passes in the wallet, accounts, catalog, switches, guard and participants.

```ts
interface SessionStartGuard {
  hold(tx, attempt: { accountId; tournamentId; gameId }): Promise<{ status: "held"; held: HeldTournament } | { status: "refused"; reason: TournamentReason }>;
  check(held: HeldTournament, chargedAt: Date): boolean;
}

interface SettlementParticipant {
  name: "loyalty" | "progression" | "tournament";
  settle(tx, session: SettledSession): Promise<JsonObject | null>;
}
```

`TournamentReason` is `not_entered`, `not_running` or `game_not_included`. `check` waits for nothing and has no access to the database. `SettledSession` is described in the [data model](./data-model.md#settledsession). The answer is stored in `effects` for the display. A participant that throws undoes the
settlement.

### Start

One transaction, in this order:

1. `requireActiveAccount` locks the account. All starts of one player therefore follow each other.
2. Look for the key. The same `requested` returns that session, another one is a conflict.
3. For an extra attempt, read the earlier session of this account, which must have ended, and take over game, stake and tournament.
4. Refuse if a session is open, or if 10 sessions were charged within the last 60 seconds.
5. `requirePartOpen("paid_sessions")`, then `requirePlayableGame`, which keeps the state of the game until the end of the transaction.
6. If a tournament is named, call `hold` of the guard. It locks the tournament for sharing, so that its closing waits, and reads entry, window and games.
7. Take the **start lock**, an advisory lock of the transaction. Only now read the clock: this instant is `charged_at`. Count the open sessions and refuse at 120. Then call `check` of the guard with `charged_at`.
8. Insert the session, then post the stake. An insufficient balance undoes everything.

Whatever can wait for a longer time comes before the start lock. "A player starts for a tournament that is being finalized while others start": the first one waits at `hold`, without the start lock, and
all others pass. A wait at any lock of a start ends after 5 seconds with 503, and nothing is charged. After the start lock, only rows of this player are locked. The account has been locked since step 1, so nobody holds them for long.

`charged_at` is read from the clock after the account is locked, never before. A booster that is committed after a charge therefore never starts before it, and the
settlement finds the same boosters for this instant, however late it runs.

The ticket is signed after the commit. A lost answer is repeated with the same key and gets the same session with a new ticket.

"Two tabs start at the same instant with different keys": the account lock lets one wait, which then finds the open session. The unique index is the second line of defence.
"Two players start while 119 sessions are open": the start lock lets one wait, which then counts 120. "The tournament ends between the choice of the stake and the start": `check` sees
`charged_at` after the end. "Start with a stake of 30" fails in the schema of the request, and "Start with a stake of 50 and a balance of 40" in the wallet. "The same key with a
stake of 10 and then of 20" ends at step 2.

### Start lock and closings

`hasOpenSessions` with `chargedBefore` takes the start lock before it looks. A start that got its instant before midnight has then either committed or not begun step 7, and every later one gets a
later instant. A closing therefore calls it as the first step of its transaction, before it locks a tournament or a season, otherwise two transactions could wait for each other. With
`tournamentId` alone no start lock is needed, because the guard and the closing both lock the tournament. A connection that dies releases the lock.

### Conditions for the closing of a season

This feature implements two `ClosingCondition` of 026, and the composition root passes them: open sessions, with `hasOpenSessions({ chargedBefore: end })`, and waiting events, with
`hasPendingEvents({ occurredBefore: end })`.

### Tickets

`packages/game-tickets` has `signTicket` and `verifyTicket` with the schema of the claims. The Platform API signs, the Game Server verifies. "A ticket is used 60 seconds after it was
issued": `verifyTicket` gets the clock as an argument and answers with `expired`. The browser then asks for another one, which charges nothing. `POST /{id}/ticket` reads the session of
the player and chooses the purpose by its state.

The answers for an open session contain the manifest that `gameVersion` of 005 gives for the stored version. A reload therefore opens the same game, also after it was hidden or changed.

### Reports

`apps/api` answers `/internal/v1` with a second HTTP server on `INTERNAL_HOST:INTERNAL_PORT` (4001), in production in the network `knit-arcade-internal` without a public route. The public server
does not know these paths. 023 uses the same listener with another kind of proof. Whichever of 007 and 023 is built first creates it, and the other one only adds its routes.

A small middleware compares the credential in constant time. Each report locks the session row and then checks: ended → `session_closed`, other instance → `wrong_instance`,
not started → `not_started`.

- **Start**: sets instance, `started_at` and `lease_until`. Repeated by the same instance, it only renews the lease. "The start is accepted and no page waits for it": no game begins and no lease follows. Until the lease runs out, a ticket to
  resume lets the Game Server repeat the start and begin. Afterwards the sweeper refunds the session. "The player cancels at the instant when the game starts" meets at the row lock: the first one changes the state, the second one is refused.
- **Lease**: `lease_until = min(now + 60 s, charged_at + 900 s)`. For an offer it sets `offer_until = now + 30 s` once. "A defeat with an offer is reported 781 seconds after the
  charge" gets the answer `offer: null`, and the state stays `active`.
- **Result**: see the settlement.
- **Failure**: refund with the reported reason.

The middle of a session writes one row every 10 seconds and logs nothing.

### Continue

`requireActiveAccount`, then lock the session, look for the key, check state, number and `offer_until`, post the price, insert the continue, and set the state to `active`. `offer_number` and `offer_until` stay until the continue is
applied. "A renewal arrives between the purchase of a continue and its ticket" therefore gets the remaining times of the offer, and the Game Server goes on waiting instead of ending the game. "A continue costs
10 beads and the balance is 9": the wallet refuses, everything is undone, and the offer is as before. The switch for new sessions does not matter here, because the session has begun. "A
continue is bought and the offer has ended on the Game Server": the result lists fewer continues than were bought, and the settlement returns the difference.

### Settlement

One transaction, called by the report of a result:

1. `lockAccount`, whatever its state, then the row of the session. "The account is blocked while its session is active" therefore changes nothing.
2. Same `result_id`: compare the digest, and give the first answer again or `idempotency_conflict`. Otherwise an ended session gives `session_closed`.
3. Check the limits that were copied at the charge. "A game without a shortest duration is completed after 1 second" passes, because `min_duration_seconds` is 0.
4. Mark continues as applied or returned. Compute `spend` and `payout`. Post the payout and the returned continues, each only if it is above 0.
5. Call the participants in the order loyalty, progression, tournament, and collect their answers.
6. Update the session, publish `game_session.settled`, commit.

"Granting the XP fails during the settlement": the exception undoes the transaction, the Game Server gets 503 and repeats, and the lease keeps the session alive meanwhile. If this lasts beyond
900 seconds after the charge, the session is refunded and an alarm names it. "The player leaves while a continue is offered" is settled like every other result, with the outcome that
the Game Server reports.

### Refund

One function for all reasons: lock account and session, check again that the reason still holds, post stake and bought continues in one ledger transaction, mark the
continues as returned, publish `game_session.refunded`, commit. No participant is called, because nothing was granted.

The sweeper runs every 10 seconds in the Platform API. It reads the identifiers of sessions that are `charged` for more than 120 seconds, or whose `lease_until` has passed, and refunds each one in a
transaction of its own. If its last successful pass is more than 45 seconds old, or there was none in this process, it starts a pause of 90 seconds and refunds nothing. "The platform is down for 5 minutes
while a game ends": the waiting result arrives within this pause. A cancellation, and a failure that the Game Server reports, do not wait.

"Result and refund arrive at the same instant" and "The result arrives after the refund" both end at the row lock and the state. The refused report is stored in `game_session_report`
after the transaction, in its own one.

### Outbox

`publish` checks the payload with its schema and inserts the event, and one delivery for each consumer that listens to its name, or for each account that the consumer names. The loop is woken by whoever commits in this process, and
otherwise looks every second. For each consumer and account it finds the open delivery with the lowest position, if its time has come. A first short transaction raises `attempts` and sets `next_attempt_at`. A second one locks the
delivery with `for update skip locked`, calls `handle` and sets `consumed_at`. "An event ends the process each time a consumer handles it": the attempt and the pause were stored before, so the next process waits, counts on, and
raises the alarm when it takes a delivery that already had 10 attempts. At most 4 deliveries run at the same time. 2 of these places are kept for events with an account, so that a tournament with 1000
participants does not hold up the results of others. "One of two consumers fails ten times": the second one has a row of its own and is not affected; the attempt after the
tenth failure starts with a line of the level `error`, which is the alarm. It is raised in one place, also for attempts that ended the process.

Positions of two transactions of one account cannot be out of order, because every producer with an account holds the lock of the account or of its wallet when it publishes. "A session is charged at
23:59:59.999 on 31 January and settled on 1 February": the event takes `occurred_at` from `charged_at`, and `settledAt` from the clock.

### Web

- `features/game-sessions/session-result.tsx` exports the component `SessionResult`, and `session-queries.ts` its query. The play page of 006 composes it with the parts of 011, 012 and 013, reads the session and,
  from its settlement on, the news of 012 and 013 in one common schedule, and passes the data as props. The component does not ask itself. It shows score and performance from the play protocol at once, says that the result is being
  settled, and fills in the value when the state is final. After 10 seconds without an end it says that this takes longer and that nothing is lost.
- `/sessions` lists past sessions with paging, `/sessions/{id}` shows one of them. Both are rendered on the server for the signed-in player. `/wallet` and the page of a game link to them.
- If the stitches are provisional, result and page say that a difference can follow, and link to the loyalty page. The stored result does not change. "A session is settled before the last season was closed" is such a case.
- A refund says in plain words what happened, and that the whole price was returned.
- The queries of TanStack Query own the state. Which other queries become stale after a session, 006 decides.
- Texts come from the catalogs of 025. The launch panel is part of 005, and the confirmation of purchases of 006.

### Views for administrators

`sessionsForAdmin(tx, { accountId, from, to, gameId, after })` belongs to the `AdminOperations` of 023, whose [contract](../023-content-management/contracts/admin-api.md) has the fields. `from` and `to` are
days of the charge and both included. It returns up to 50 sessions, newest first. `failure` is the reason of the refund, and `continuesPaid` the number of bought continues. 023 checks the right and writes the audit.

### Export and deletion

The `AccountParticipant` of this module returns all sessions with their continues for the export. Before a deletion it looks for an open session and refuses with `open_game_session`: "The player deletes the account while a session is
open". Both run in the transaction of 003, which holds the account. A deletion changes nothing here.

### Demo sessions

Nothing here is built for them. The test plays a demo with the page of 006 and the Game Server of 022, and compares the number of rows of all tables of `platform` before and after.

### Failure and loss

| Failure | Behaviour |
|---|---|
| PostgreSQL is down | Starts, purchases and reports answer 503. The Game Server and the browser repeat. The sweeper pauses and waits 90 seconds after the return |
| Valkey is down or empty | No effect |
| The Game Server is down | The page charges only after the game is ready (006). The player can cancel, otherwise the refund follows after 120 seconds. Running sessions are refunded after 60 seconds |
| The Platform API is down | Running games go on. Leases and results wait and are repeated |
| The private key is missing | The Platform API does not start and names the setting |

### Observability

- One log line for each start, end and refused report, with session, game, reason and duration, and without account or balance.
- `error`, and so an alarm: a refund because of `lease_expired`, an `invalid_result`, a wrong credential, the tenth failure of a delivery, and a session that is open more than 900 seconds after its charge.
- Numbers for 028 in the log once a minute: open sessions by state, refunds by reason, open deliveries and the age of the oldest one.

### Transition

Two new migrations only add tables. Without games in the catalog no session can start, so the feature can be released before 005 and 022. Settings: `TICKET_PRIVATE_KEY`,
`TICKET_KEY_ID`, `GAME_SERVER_CREDENTIAL`, `INTERNAL_HOST` and `INTERNAL_PORT` for the API, `TICKET_PUBLIC_KEYS` and the same credential for the Game Server. In production they are credentials of Pier.

## Test Strategy

| Layer | What is observed | Data, time and isolation |
|---|---|---|
| Unit, next to the code | Payout, price, spend and limits as pure functions. Tickets: signature, expiry, forged and changed ones. Settings | No store. The clock is an argument |
| Integration with PostgreSQL | Balances, rows, events and answers of the HTTP routes. Simultaneous requests really run at the same time, on several connections | Real wallet, accounts and catalog as soon as they exist, otherwise stand-ins of the interfaces. Each test has its own accounts. Tests of the limit of 120 have a database of their own. The clock of the application is set by the test |
| Generated sequences | The rule of SC-002 after each sequence | `fast-check` prints the seed. One schema for each worker |
| Loss of the Game Server | Refunds after `kill -9` of the real process | The clock of the API is moved by the test, after the last lease arrived |
| Browser | Result, history, demo without a trace, keyboard and a phone | The Game Server of 022 with one game. Accounts created through the API |

Races are provoked: a test holds the lock of the row in a transaction of its own, starts both requests, waits until PostgreSQL shows both as waiting, and lets go. No test waits for a fixed time.

## Project Structure

### Documentation (this feature)

```text
specs/007-game-sessions/
├── spec.md
├── edges.md
├── scenarios.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── domain-events.md
│   ├── http-api.md
│   ├── session-reports.md
│   └── tickets.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/api/src/
├── app.ts, config.ts, main.ts, internal-server.ts
└── modules/
    ├── game-sessions/      # rules, start, tickets, continue, reports, settle, refund, sweeper, read, routes, index
    └── outbox/             # publish, deliver, pending, index
apps/web/src/
├── features/game-sessions/ # result, history, queries
└── routes/                 # sessions.index.tsx, sessions.$sessionId.tsx
packages/contracts/src/     # game-sessions.ts, session-reports.ts, domain-events.ts
packages/database/src/migrations/
packages/game-tickets/      # signTicket, verifyTicket, script for keys
tests/integration/src/game-sessions/
tests/integration/src/outbox/
tests/e2e/src/
```

**Structure Decision**: One capability in the monolith, and a second small one for the outbox, because every module with events uses it. Tickets are a package of their own, because two processes
need the same code and neither may import the other.

## Complexity Tracking

| Deviation | Why it is needed | Simpler alternative and why not |
|---|---|---|
| A second process decides results (principle III, version 1.0.0) | The owner decided on a separate Game Server. The amendment 2.0.0 is proposed | Rules inside the Platform API: contradicts this decision, and a crashing game would stop the platform |
| An outbox with one row for each delivery | Statistics, quests, achievements and rankings must follow a settlement without being able to stop it | Calling them inside of the settlement: one defect in a ranking would stop all payouts |

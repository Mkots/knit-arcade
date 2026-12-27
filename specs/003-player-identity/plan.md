# Implementation Plan: Player Identity

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

> **State**: designed, not implemented. No code, table, route or test of this plan exists yet.

## Summary

A module `identity` in the Platform API owns accounts, credentials, sign-in sessions, links, emails and blocks in PostgreSQL. Creating, exporting and deleting an
account calls other modules through one interface, in one transaction. The web application keeps the token of a session in a cookie of its own host and passes
requests of the browser on to the Platform API. Emails leave through a queue in PostgreSQL over SMTP. Limits against guessing count in Valkey, and in the process while it is down.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Hono, Kysely, Zod, iovalkey, React with TanStack Start and Query, as today. `node:crypto` for Argon2id. New: `nodemailer` 11.2 in `apps/api`, and Mailpit 1.35 as
a container for development and tests

**Storage**: PostgreSQL, schema `platform`, see [data-model.md](data-model.md). Valkey only for counters

**Testing**: Vitest for unit and integration tests, Testcontainers with PostgreSQL, Valkey and Mailpit, Playwright with axe in the projects `desktop` and `phone`

**Target Platform**: Linux containers on one server, and current browsers from 320 pixels on

**Project Type**: Module of the backend, and a feature with routes in the web application

**Performance Goals**: Checking a session adds one read by primary key to a request. The budgets of platform-quality for reads apply. A registration and a sign-in answer within 1 second at the 95th
percentile with 10 simultaneous ones, including the hash

**Constraints**: At most 2 password hashes at once, 38 MB. No transaction waits for the network. No personal data in logs or reports. No token at rest in readable form

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web), [backend](../../.specify/memory/stack.md#backend),
[data](../../.specify/memory/stack.md#data), [testing](../../.specify/memory/stack.md#testing), [production](../../.specify/memory/stack.md#production).
Accepted: [ADR-0003](../../.specify/memory/adr/0003-render-the-web-application-with-tanstack-start.md),
[ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0006](../../.specify/memory/adr/0006-use-valkey-only-for-ephemeral-data-that-can-be-rebuilt.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0013](../../.specify/memory/adr/0013-treat-every-game-as-untrusted-by-the-platform.md),
[ADR-0020](../../.specify/memory/adr/0020-expand-the-schema-first-and-migrate-in-a-one-off-container.md),
[ADR-0023](../../.specify/memory/adr/0023-keep-the-credentials-of-production-in-the-environment-of-pier.md).
**Accepted by the owner on 2026-12-27, after this plan was written**:
[ADR-0031](../../.specify/memory/adr/0031-keep-accounts-in-the-platform-api-and-their-sessions-in-a.md),
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md),
[ADR-0035](../../.specify/memory/adr/0035-send-email-through-smtp-from-a-durable-queue.md),
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md).

**Scale/Scope**: 7 tables, 12 operations over HTTP, 5 pages, designed for 100 000 accounts

## Constitution Check

Checked against version 1.0.0, which was in force until 2026-12-27. This feature does not need amendment 2.0.0.

| Principle | Result |
|---|---|
| I. Specification First | Pass. Specification, edge cases and contracts precede the code. Each requirement has its tasks |
| II. Verification Is Evidence | Pass. Tests run against real PostgreSQL, Valkey and a mail server. No new source of reports |
| III. Modular by Capability | Pass. One module with one public entry. It gets `grantEmailBonus`, `requirePartOpen`, the outbox and the participants as arguments, and imports no other module |
| IV. Server Authority | Pass. The gateway has no rule about accounts. The bonus has a unique key in the ledger. Valkey only counts attempts |
| V. Games Are Independent and Untrusted | Pass. The cookie never reaches the origin of a game, and requests from there are refused |
| VI. Strict and Explicit TypeScript | Pass. Bodies, headers, cookies, settings and rows of the word lists are validated with Zod or by types |
| VII. Accessible, Server-Rendered Interfaces | Pass. Pages render on the server, forms are native elements, and `/account` says when the backend is down |

The check was repeated after the design with the same result.

## Design

### Module and its neighbours

`createIdentity({ database, valkey, clock, logger, random, mailer, participants, grantEmailBonus, requirePartOpen, publish })` returns the routes, the functions of the
[data model](data-model.md#functions-for-other-modules), and the two loops with a `stop`. The composition root `apps/api/src/main.ts` creates it. Content management calls identity to block an account, and identity asks it whether
the registration is open. Neither imports the other, because both functions are arguments.

### Every request

1. The gateway checks path, method, origin and size, and builds the headers of the [contract](contracts/gateway.md). The origin is compared as a whole text, so "A sign-out carries the origin http://knit-arcade.win instead of https"
   ends here, and the Platform API gets no request.
2. The Platform API compares `x-gateway-key` in constant time. Without it, `/v1` answers `not_found`.
3. The token is hashed, and the session is read together with the state of the account and a block in force. A valid one sets the identity of the request, and an old
   `last_used_at` is written. Anything else is a guest. The cookie is not touched, so in "The answer to a request with the old session arrives after a new sign-in" the new session stays.
   Only a sign-out, a reset and a deletion answer with `x-session-end`.
4. An operation that needs a player answers `sign_in_required` to a guest.

Reading PostgreSQL each time means that an ended session or a new block counts from the next request on. No session is kept in Valkey, so its loss signs nobody out.

### Registration

1. Check the inputs. Read the key: if it exists, go to the repetition below, without counting a registration. Otherwise count the attempt, and check the limit and the rules for passwords. The length of an address is counted without the spaces around it, which decides "An address with 254 characters, then one with 255". Hash the password outside of the transaction.
2. Begin. Insert the key into `registration_key`. If it exists, wait for the other transaction, roll back, and go to the repetition below.
3. `requirePartOpen(tx, "registration")`, so that a repetition gets its answer also after the registration was switched off.
4. Insert the account with a generated nickname, `on conflict (nickname_key) do nothing`, up to 10 times. A violation of `account_email_key` is `email_taken`. In the case "All 10 generated
   nicknames are taken", roll back and answer `unavailable`.
5. Call `accountCreated` of each participant. The wallet posts the starting balance here, under the key of its own specification.
6. Insert the email for confirmation and the session. Commit.

**Repetition**: compare the address with `email_key` and the password with the hash. Both equal: a new session and the same account. Otherwise, or if the account is closed, `idempotency_conflict`. The
comparison uses the limits of a failed sign-in, so a known key helps nobody to guess. An attempt that ends as `unavailable`, also by a failure of the database, is given back. So "The tenth registration of a network address is repeated because its answer was lost" is answered. The
case "The answer of a registration is lost and the browser repeats it with the same key and inputs" ends here, and "The starting balance cannot be written during a registration" in the rollback of step 5.

### Sign-in and sessions

The limiter counts the attempt first. The password is checked outside of a transaction, for an unknown address against a fixed hash. Then, in one transaction: lock the account, compare that the
hash is still the one that was checked, look for a block, delete the session that came with the request, and insert the new one. A block or a new password that commits meanwhile is
therefore never passed by. The answer about a block is only given after the right password.

Every transaction that locks the account reads the clock after the lock, so the instants of one account never run backwards.

A session is valid by the formula of the data model, with the clock of the process. "A session is used on days 29, 58 and 87, and again on day 90" fails at the last use because of the 90 days after its start.

The page to return to is a parameter `to` of `/sign-in` and `/register`. It is resolved against the origin of the platform, and used only if the result has this origin, the text starts with one `/`, and the target is none of
the account pages without a session. Otherwise it is `/`. "The page to return to after a sign-in is //evil.example/play" ends in the lobby.

### Passwords

One function holds the rules for all three places. Changing or resetting updates the hash and deletes sessions, links and a pending change in one transaction with the account locked. A change compares the
old hash again after the lock, so that of two simultaneous changes one is refused.

### Links

A link is looked up by its hash, then the account is locked, then the link is read again `for update`. So "One reset link is used by two requests at the same instant" has one winner, and the other gets `link_invalid`. The result
depends on the purpose:

- **confirm**: sets `email_confirmed_at` if it is null, and calls `grantEmailBonus(tx, accountId)` of the wallet, which owns the amount and the key. An address that is confirmed already gives `already_confirmed`.
- **change**: replaces the address, sets `email_confirmed_at`, deletes the pending change and all links to the old address, and calls `grantEmailBonus` as well. The wallet grants nothing if the account had the bonus before, which decides "An address is confirmed,
  changed to a second one, and that one is confirmed too". A violation of `account_email_key` rolls back and is `email_taken`, as in "Two accounts request new@example.com and both confirm it". The pending change is then removed.
- **reset**: sets the password as above.

Opening the page sends no request. "A mail scanner opens a confirmation link and never presses the button" therefore changes nothing.

### Email

An operation inserts a row and commits. The loop wakes up at once, and otherwise every 5 seconds:

1. In one transaction: take up to 10 due rows with `for update skip locked`, count the attempt, and set `next_attempt_at` 60 seconds ahead as a lease. Decide what is still wanted: for a reset look up the address, for a
   confirmation check that it is not confirmed yet, for a change that it is still pending. Rows without a reason are deleted. For the others create a token and store the link. Commit.
2. Send without a transaction, at most 3 at once.
3. Accepted: delete the row. Failed: set `next_attempt_at` by the common rule for repetitions, at most to `give_up_at`. At `give_up_at` the row becomes `given_up`, loses its recipient, and an error with its kind and identifier is logged and reported.

A crash between 2 and 3 sends the message again after the lease. Every link in these messages works. In the case "The mail server is down for 61 minutes after a reset was requested" the row is given up after 60 minutes, and no email arrives later. SIGTERM stops
taking rows and waits for those being sent, up to 10 seconds.

Texts are in a catalog of the API with a plain text and a simple HTML part. The language is English until a player can have another one on the server.

### Limits

As in the table of FR-020, by one function `attempt(name, key)` with `succeeded()` to give the attempt back. A limiter on Valkey and one in the process share the interface, and a wrapper uses the second when the first fails or needs more than 200 ms.
"The store of the counters stops between two wrong passwords" continues in the process, which refuses the sixth one that it counted itself. When Valkey is empty or comes back, counting starts there again. Nothing of value depends on it.

### Export

One transaction, `repeatable read` and read only, so that all modules show one moment. Each participant returns a JSON value. The first error ends the export with `unavailable`, and nothing was sent before. The size is dominated by sessions and transactions, about 5 MB for
10 000 of them.

### Deletion

1. Check the password outside of the transaction, with the limit.
2. Begin, lock the account, compare the hash again.
3. Ask `mayClose` of every participant. The one of game-sessions answers `open_game_session`.
4. Call `closeAccount` of each participant in the common lock order.
5. Delete and clear the rows of this module, write `account.closed`, commit.

A paid session begins with `requireActiveAccount`, which takes the same lock. So in "A paid session starts while the account is being deleted" either the session is there in step 3, or its start finds a closed account.

### Blocks

`blockAccount` locks the account, reads the clock, and refuses an end that is not later, which decides "A block whose end is the present instant". Then it ends the present entry, inserts the new one and deletes all sessions. Links for a reset still work for a blocked account, but the sign-in stays refused. The end needs no job: every reader compares with the clock, with the end excluded, which decides "A block until 12:00 and sign-ins one millisecond
before and exactly at 12:00". Operations that spend or grant on request call `requireActiveAccount` in their own transaction. The audit of commands belongs to content-management and is written in the same transaction.

### Pages

| Route | Content |
|---|---|
| `/register`, `/sign-in` | Two fields each, links to each other, to the reset, and to the privacy policy and the terms |
| `/reset-password` | Without a token the form for the address, with one the form for the new password |
| `/confirm-email` | A sentence and one button, then the result |
| `/account` | Address with its state, change of address and password, sign-out here and everywhere, export, deletion. A guest is led to `/sign-in?to=/account` |

`/account` is a list of sections in `apps/web/src/features/account/sections.ts`: address, password, sign-out, then those of other features, and export with deletion last. Another feature adds one component file in its own directory and
one line in this list, with the identifier of the section, its title from the catalog of texts, and the component. A section gets no data from the page. It loads its own, and fails alone. Game-storage adds "Saved games" with the list and the deletion this way.

`/account` reads through the gateway function on the server and has its state in TanStack Query. An error stands at its field, is connected with it for assistive technology, and gets the focus. The address stays in the field after an error, and the password field is emptied.
While a request runs, the button is busy and does not send again. The key of a registration is created with the first press and kept until an answer other than 503 and 429 arrives. After `idempotency_conflict` the page leads to the sign-in, because an account may exist already. All five pages have `noindex` and are never cached. The mascot, notices, dialogs, texts and layout come from app-shell.

### Change of the player

The marker of the change of player belongs to this feature. It is a random UUID under the key `knit-player-marker` in `localStorage`, and says nothing about the account. `apps/web/src/features/account/player-change.ts` exports:

| Function | Effect |
|---|---|
| `changePlayer(target)` | Writes a new marker, clears the QueryClient, and loads `target` as a new document, not as a route of the client |
| `readMarker()` | The present marker, or null if the storage is not available. Lobby-content reads it for pages that the browser brings back from its memory |
| `watchPlayer()` | Started once in `client.tsx`. When another tab writes the marker, it hides the page, clears the QueryClient and loads the page again |

`changePlayer` is called after the answer to a registration, a sign-in, a sign-out here or everywhere, a reset and a deletion. It is also called when a page that was loaded for a player gets `sign_in_required`, or an account of `null`: the session
was ended elsewhere, by its time, by a block or by a new password. A page that was loaded for a guest does not react to these answers, so nothing loads in a circle. A change of the password keeps the session of this browser and changes no marker.

In "A player signs out in one tab while another tab shows the wallet" the second tab gets the event of the storage at once. Without `localStorage`, a page reads `GET /v1/account` again when it becomes visible or gets the focus. Another nickname than at its start, an account of `null`, or an account on a page for a guest counts as a change of player. A game in another tab is loaded again as well, and its session follows the rules for a lost connection.

### Failures

| Failure | Behaviour |
|---|---|
| PostgreSQL is down | `unavailable`. Pages for guests still render |
| Valkey is down or empty | Everything works, limits count in the process |
| Mail server is down | Everything but the arrival of emails works |
| Platform API is down | The gateway answers `unavailable`, forms keep their input |
| Process stops | The transaction is rolled back, or complete. Emails are repeated after their lease |

### Settings

| Name | Application | Meaning |
|---|---|---|
| `GATEWAY_KEY` | web, API | At least 32 characters. The API accepts two, separated by a comma |
| `API_INTERNAL_URL` | web | Address of the API inside of the server |
| `WEB_ORIGIN` | web, exists in the API | The exact origin of the platform |
| `SMTP_URL`, `MAIL_FROM` | API | Optional together. Without them emails wait and are given up, and the start logs a warning |

`GATEWAY_KEY` is generated with the other credentials of production, and `SMTP_URL` comes from the owner. That the containers of web and API reach each other over the network of the proxy follows from
[production-infrastructure](../002-production-infrastructure/plan.md#networks) and has to be checked at the first deployment.

### Transition

There are no accounts today, so there is nothing to convert. The migration only adds tables, and an earlier release works with the newer schema. The order of the release is: API with the key, then web. The status on the start page keeps asking `api.knit-arcade.win/health`.
The registration stays switched off or unannounced until the owner has set up the mail server, because recovery does not work before.

### Observability

One line for each event, with `requestId` and without address, nickname, token or network address: `account registered`, `sign-in refused` with its code, `account closed`, `account blocked`, `email sent`, `email given up`, `limits counted in the process`. The cleaner runs every hour and logs how many rows it removed.
The number of waiting emails and the age of the oldest are logged with each run of the cleaner.

## Tests

| Layer | What is observed | Data, time, isolation |
|---|---|---|
| Unit, `apps/api` | Rules for passwords, form of nicknames | No services. Random values are arguments |
| Unit, `apps/web` | What the gateway sends, refuses and removes. Pages to return to | A small HTTP server in the test plays the Platform API |
| Integration | Answers over HTTP, rows, ledger, messages in Mailpit, for all operations, races and failures | The application of the API in the process of the test with a clock and random values of the test, and real PostgreSQL, Valkey and Mailpit. One database for each file, new addresses for each test, and a network address of its own for each test, so that limits do not meet |
| End to end | Forms, focus, keyboard, small screen, cookie, refusals between origins, two tabs of one browser | Production build, both projects. Each test registers its own player |

- **Time** is the clock argument. No test waits for 60 minutes or 30 days.
- **Races** start both requests while the test holds the lock on the account in a transaction of its own, and then releases it.
- **Failures** of other modules come from a participant of the test that throws or refuses. Mailpit and Valkey are stopped and started as containers.
- **Personal data after a deletion**: the test reads every column of every table in `platform` as text and looks for address and nickname, so a new table is included without a change.

## Project Structure

### Documentation (this feature)

```text
specs/003-player-identity/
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
    ├── gateway.md
    └── http-api.md
```

### Source Code (repository root)

```text
apps/api/src/
├── gateway-key.ts                     # refuses /v1 without the key
├── config.ts, main.ts, app.ts         # settings and composition, changed
└── modules/identity/
    ├── index.ts                       # createIdentity, the only entry
    ├── routes.ts, authenticate.ts
    ├── accounts.ts, participants.ts, blocks.ts
    ├── register.ts, nickname.ts, nickname-words.ts, email-address.ts
    ├── password-rules.ts, common-passwords.ts, password-hash.ts
    ├── sign-in.ts, sign-out.ts, sign-in-sessions.ts, limits.ts
    ├── links.ts, reset-password.ts, change-password.ts, confirm-email.ts, change-email.ts
    ├── email-queue.ts, send-emails.ts, email-texts.ts
    └── export-account.ts, close-account.ts, clean-up.ts
apps/web/src/
├── features/gateway/                  # forward.server.ts, session-cookie.server.ts
├── features/account/                  # forms, queries, texts, return-path.ts, player-change.ts
└── routes/                            # api/$.ts, register.tsx, sign-in.tsx, reset-password.tsx, confirm-email.tsx, account.tsx
packages/contracts/src/identity.ts
packages/database/src/migrations/<next>-create-identity.ts
tests/services/src/index.ts            # Mailpit, added
tests/integration/src/identity/
tests/e2e/src/                         # registration, sign-in, account-links, account-page
infrastructure/                        # stacks/api.yaml, stacks/web.yaml, operations/src/inventory.ts
```

**Structure Decision**: the layout of a module in [the architecture](../../docs/architecture/overview.md#a-module-of-the-backend). Tests that need services are in `tests/integration`, as today.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | | |

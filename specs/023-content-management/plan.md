# Implementation Plan: Content Management and Administration

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

A separate application `apps/cms` with Payload CMS 4 holds drafts, administrators, roles and schedules. It sends every publication and command with a signed proof to an
internal listener of the Platform API. There, the module `administration` checks the proof, the permission and the order of versions, calls the module that owns the data, and writes the audit in the same
transaction. Players only ever read from the Platform API.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: new in `apps/cms` only: `payload`, `@payloadcms/tanstack-start`, `@payloadcms/db-postgres`, `@payloadcms/storage-s3`, `@payloadcms/ui`, all
pinned to the same version of 4.x, with `@vitejs/plugin-rsc` and `graphql` as their peers. In `apps/api`: none

**Storage**: PostgreSQL, schemas `cms` and `platform`. RustFS, bucket for assets below `public/cms/`. Valkey is not used

**Testing**: Vitest for units, contracts and integration with Testcontainers. Playwright. `tests/infrastructure` for the stack

**Target Platform**: One container behind the proxy as `cms.knit-arcade.win`. Browsers on a desktop

**Project Type**: Web application and a module of the backend

**Performance Goals**: 95 of 100 publications answered within 5 seconds. Switches in force within 5 seconds

**Constraints**: 640 MB of memory for the CMS. No access from the CMS to `platform` or from the API to `cms`. The CMS may be down

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web), [backend](../../.specify/memory/stack.md#backend),
[data](../../.specify/memory/stack.md#data), [testing](../../.specify/memory/stack.md#testing), [production](../../.specify/memory/stack.md#production).
Accepted: [ADR-0003](../../.specify/memory/adr/0003-render-the-web-application-with-tanstack-start.md),
[ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0016](../../.specify/memory/adr/0016-run-production-on-one-server-with-docker-compose.md),
[ADR-0020](../../.specify/memory/adr/0020-expand-the-schema-first-and-migrate-in-a-one-off-container.md),
[ADR-0021](../../.specify/memory/adr/0021-store-objects-in-a-dedicated-rustfs.md),
[ADR-0022](../../.specify/memory/adr/0022-track-errors-with-rustrak.md),
[ADR-0023](../../.specify/memory/adr/0023-keep-the-credentials-of-production-in-the-environment-of-pier.md),
[ADR-0025](../../.specify/memory/adr/0025-deploy-the-applications-from-tags-through-pier.md).
**Accepted by the owner on 2026-12-27, after this plan was written**:
[ADR-0029](../../.specify/memory/adr/0029-manage-content-and-operations-with-payload-cms-4-in-its-own.md),
[ADR-0030](../../.specify/memory/adr/0030-publish-from-the-cms-as-versioned-commands-of-the-platform.md),
[ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md),
[ADR-0034](../../.specify/memory/adr/0034-use-utc-and-close-seasons-only-when-nothing-is-open.md),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md)

**Scale/Scope**: up to 20 administrators, 13 collections of content, 19 permissions, 5 switches

## Constitution Check

Checked against version 1.0.0, which was in force until 2026-12-27, and amendment 2.0.0.

| Principle | Result |
|---|---|
| I. Specification First | Pass. Specification, contracts and plan precede the code |
| II. Verification Is Evidence | Pass. Tests run in the existing sources, plus one new source `cms` for the unit tests of the new application |
| III. Modular by Capability | **Not with 1.0.0**, which demands one deployable backend. Passes with 2.0.0, which allows the content management as a process of its own that reaches data only through the Platform API. It is in force since 2026-12-27 |
| IV. Server Authority | Pass. The Platform API checks every publication and command. An effect, its repetition key and its audit entry are one transaction |
| V. Games Are Independent and Untrusted | Pass. A definition names an address and rules, and brings no code |
| VI. Strict and Explicit TypeScript | Pass for our code. The types that Payload can generate are not used. What comes from it is checked with schemas |
| VII. Accessible, Server-Rendered Interfaces | Pass. Players are not affected by a failure of the CMS. Our own views in the panel work with a keyboard |

After the design: unchanged.

## Design

### Parts

```mermaid
flowchart LR
  person[Administrator] -->|HTTPS| cms[apps/cms<br/>Payload]
  cms --> own[(schema cms)]
  cms -->|pictures| s3[(RustFS<br/>public/cms/)]
  cms -->|signed requests<br/>knit-arcade-internal| listener[apps/api<br/>internal listener]
  listener --> admin[module administration]
  admin -->|DefinitionKind| owners[modules of the kinds]
  admin -->|AdminOperations| data[identity, wallet,<br/>game sessions, tournaments]
  owners & data & admin --> pg[(schema platform)]
```

### Trial before everything else

Payload 4 is a beta. The first task builds the smallest CMS in a directory outside of the repository and writes the results into [research.md](research.md). It passes if **all** hold:

1. It builds with Vite 8 and type-checks with TypeScript 7 and our settings, with `skipLibCheck` as today and no `any` in our code.
2. Its migrations run in the schema `cms` with a role that gets an error for `platform`.
3. A picture is stored in RustFS and can be read without a credential, and one outside of `public/` cannot.
4. A due publication is sent once, also after a restart in between.
5. The limit of 640 MB holds while 5 people save, upload and publish for 10 minutes.
6. The hooks for the sign-in described below work.

If 1 fails only because of the types, `apps/cms` may use TypeScript 6 for its own check, which needs a decision of the owner. If the adapter is the cause of a failure, repeat with `@payloadcms/next`. If
neither passes, stop and ask the owner. Production needs a stable 4.x, or the acceptance of a named beta by the owner. A release leaves the CMS out while its beta is not
named in `infrastructure/operations/src/inventory.ts` as accepted, so the other applications do not wait for it. A test of the tooling proves that.

### Sign-in and administrators

- The collection `administrators` uses the accounts of Payload: `maxLoginAttempts` 5, `lockTime` 15 minutes, `tokenExpiration` 8 hours, `useSessions`, no API keys of Payload, and `removeTokenFromResponses`.
  Programs use the [access tokens](../029-cms-cli/plan.md#access-tokens) of ADR-0041. The cookie is `Secure`,
  `HttpOnly` and `SameSite=Strict` for the host only, and only the own origin is allowed for requests that change something. GraphQL is switched off.
- Payload extends a sign-in session when it is refreshed. A hook refuses `refresh`, so 8 hours are the end.
- Payload names a locked account. A hook for errors turns this, an unknown address, a wrong password and a deactivated account into one answer. A hook before the sign-in refuses everybody
  who is not `active`. An unknown address takes the time of one password check, so that the duration does not tell the difference.
- The user is loaded for each request with its roles. A deactivation deletes the sign-in sessions, and the check of `state` is part of the permission check, so an old sign-in is worth nothing.
- The link comes from the reset token of Payload, 24 hours, created inside with sending switched off. The public operation "forgot password" is refused by a hook, because it would replace the token. Using the
  link sets the password, deletes the token and makes an invited administrator `active`.
- The first administrator comes from the command `administrator:create`, which takes an advisory lock and refuses if one exists.

### Permissions

`packages/contracts/src/permissions.ts` has the list as a constant, which both applications use. In the CMS, one function `requires(permission)` is the access control of each collection, field, endpoint and view. The
start roles and their permissions are created by the first migration. A test walks through all collections and endpoints and fails for one without this function, so nothing is open by accident.

Owner: a change of an administrator or a role takes the advisory lock `cms.owners` and counts active owners before its commit. Two changes at the same time therefore wait for each other, and the second one sees the
result of the first.

### Drafts and versions

- Payload keeps the earlier versions, but its drafts are off, and with them its states, its button and its schedule. Every saved document is a draft of ours, and only `publications` knows what is in force.
- A save sends the version it is based on. The hook locks the row with `for update`, compares, raises `version`, and writes the audit entry in the same transaction. A difference is answered with 409, the
  name and the time of the latest save. The form keeps its input and offers to open the latest version beside it.
- The form for each kind has only the fields of its schema. Closed lists come from `packages/contracts`. The CMS only checks that a picture has its text before
  it is published. Everything else is checked by the Platform API alone, whose reasons appear at the fields, so there is no second set of rules to keep equal.

### Publications

One table is the queue, see the [data model](data-model.md#publications). Pressing "Publish" creates a row in `waiting` with the complete document, and calls `deliver(publication)` at once. The same function is called by a
loop every 5 seconds for all rows that are due.

`deliver`:

1. Claim the row: set `nextAttemptAt` to 15 seconds ahead where it is still due. Only one caller succeeds. It does not claim a row while an older one of the same document is `sending`.
2. Refuse if the administrator is not active or lacks the permission, and mark it as outdated if a higher version was accepted. This only applies to a row that was never sent (`attempts = 0`). One that was sent
   before and lost its right is not sent again: step 5 decides. Then count the attempt and store `sending`.
3. Send with a new proof and a time limit of 5 seconds. No transaction is open meanwhile.
4. Write the answer by the [table of failures](contracts/publications.md#failures). Without one, set the next attempt by the shared rule. 24 hours after `dueAt`, a scheduled one becomes `failed`.
5. An open result: read the version in force with `GET …?id=`. The proof names the administrator of the publication and has only the permission to edit the kind. If it is this version with the same content, the state is `accepted`. Otherwise it is `failed`, or `refused` for
   a lost right. While the platform does not answer, a `failed` row keeps `verifyAt`, and the loop asks again by the shared rule until it does.

The state after a crash between 3 and 4 is `sending`, and the repetition gets the first answer. A second publication of a document stays `waiting` until the
first has left `sending`. A newer version that is published turns an older `waiting` one into `outdated`, because it was never sent. One that was sent may be in force although its answer was lost, so it is always repeated or checked first.

### Module `administration` in the Platform API

`PUT` of a version, in one transaction:

1. `pg_advisory_xact_lock` for kind and identifier, then read `definition`. This lock is only ever taken first and only here, so it does not disturb the common order.
2. Compare versions and `content_hash`. Answer a repetition at once. For a conflict, write the audit entry with its code, commit and answer.
3. Refuse a withdrawal if the kind is not `withdrawable`. Set a savepoint and call `applyDefinition`. If refused, return to the savepoint and only write the audit entry.
4. Otherwise store `definition` and the audit entry, and commit.

A command, in one transaction:

1. Insert the key into `admin_command`. A second request waits here for the first one, then finds the row and answers from it.
2. Savepoint, call the function of the owner. It takes its own locks in the common order.
3. Refused: return to the savepoint. In both cases store the answer and write the audit entry, and commit.
4. Thrown, for example `unavailable` from 021: undo everything with the key, and answer 503. The repetition with the same key starts again.

If the process stops anywhere, nothing of it exists, and the repetition does the work. A query writes its audit entry before it answers.

`requirePartOpen` reads the row of the part in the transaction of the caller, without a cache. A change is in force as soon as it is committed. A start that read the row just before is an action that began before.

`siteSettings(tx)` returns the accepted document `settings` or the values before the first publication, for the endpoint of 024.

### Deletion of an account

The composition root passes the function `accountParticipant` of this module to 003. It updates the audit rows of the account in the open transaction, after all locks for value, and waits for no other lock. An administrative command
for the same account locks the account first, so its entry is either there before the deletion and erased with it, or the command finds a deleted account. The entry of a command or adjustment for a deleted account is written without its
reason. The CMS keeps no reason about a player, so nothing has to be erased there. The names of administrators in the ledger are resolved in the CMS from their identifiers.

### Proof and internal listener

`apps/api` opens a second HTTP server for `/internal/v1` on `INTERNAL_HOST:INTERNAL_PORT` (4001), in production the address in the network `knit-arcade-internal`. The public one has no route for these paths. 007 uses the
same listener with its own credential. The [contract](contracts/publications.md#proof) has the claims. The keys are `ADMIN_PROOF_PUBLIC_KEYS` in the API and `ADMIN_PROOF_PRIVATE_KEY` in the CMS. For a rotation the API first gets
both public keys, then the CMS the new private one.

### Pictures

The upload reads the first bytes to find the type, and the size of the picture from its header, before it stores anything. The path is random. The browser never uploads directly to RustFS. The credential of the CMS can only
read, write and delete below `public/cms/`. A deletion looks for the path in the last
accepted version of every document, and in those that are waiting, scheduled, being sent or failed without a check. For `item` and `achievement` the last accepted document that was not a withdrawal counts, because owners of a withdrawn item and players with a tier still see its picture. `publications`
keeps these documents. A shipped picture is no file of the CMS and cannot be deleted here.

The transformer of Payload for Sharp makes the smaller version during the upload, as WebP with quality 75, and Payload deletes it together with the picture. The web application chooses by the width of the window and not by
`srcset` with widths, because a phone with three pixels per point would then load the large picture. [The reasons](research.md#a-smaller-version-of-each-picture) have the measurements.

### Views of our own

In the panel: "Players" with search, histories and commands, "Tournaments" with cancelling, "Switches", "Audit" with two tabs. They call endpoints of the CMS, which check the permission, sign a proof and pass the answer on. Nothing is stored.
A command first shows a dialog with the player or tournament, the effect and the reason. Its key is created when the dialog opens, so a double click and a repetition have the same one.

### Failures

| Failure | Result |
|---|---|
| CMS down | Players notice nothing. Schedules run after its return |
| Platform API down | Drafts can be saved. Publications wait. Queries and commands say that the result is missing |
| PostgreSQL down | Both are down. After the return everything goes on as stored |
| RustFS down | An upload fails with a reason. Everything else works |
| Valkey empty or down | No effect. This feature stores nothing there |
| Backup restored | Both schemas come from the same backup. If versions differ nevertheless, "take over" and the next save repair it |

### Transition

- The tables are new, so the migrations only expand the schema. The CMS has its own migrations, run by the one-off stack before the start.
- Definitions that the platform ships with are applied by the API at its first start. The existing manifest of games is taken over by 005.
- The daily backup already contains the whole database and the assets. The restoration test gets the schema `cms`.

### Observability

Counters by kind and result of publications and commands, the age of the oldest unanswered publication, and the number of refused proofs, all as log lines with `requestId`. Error level: a refused proof, an idempotency conflict, a
publication without an answer for 15 minutes. Errors of the CMS go to a project of its own in Rustrak, without request bodies. Reasons, email addresses and proofs are never logged.

### Edge cases

| Case | Produced by |
|---|---|
| A signed-in player opens the CMS with the cookie of the platform | The cookie is bound to another host, and the CMS only knows its own accounts |
| The password is wrong 5 times in a row and right the sixth time | `maxLoginAttempts`, `lockTime` and the hook for errors |
| An administrator is deactivated and sends a request with the old sign-in | Deleted sign-in sessions, check of `state` in each request |
| Two owners deactivate each other at the same time | Advisory lock and the count of active owners |
| Two administrators save on top of version 3 | Lock of the row and comparison of the version |
| The answer to version 4 is lost and version 4 is sent again | Equal `content_hash` |
| Version 5 is accepted before the scheduled version 4 is due | Step 2 of `deliver` |
| A publication is scheduled for 18:00 and the CMS is off until 18:10 | The loop takes everything that is due |
| The administrator of a schedule is deactivated before it is due | Step 2 of `deliver` |
| The proof for an adjustment of 500 beads is sent with an amount of 5000 | The claim `request` |
| The same adjustment arrives twice at the same time | The primary key of `admin_command` |
| Paid sessions are switched off while one is running | Only starts ask for the switch |
| A text file is uploaded as banner.png | The type is found from the content |
| The picture of a banner in force is deleted | Search in the documents in force |
| An account with a block and an adjustment is deleted | `accountParticipant` in the transaction of the deletion |
| The deletion of an account fails after the reasons were erased | The same transaction is undone as a whole |
| The answer to version 4 is lost and version 5 is published and refused | Version 5 stays `waiting`, and version 4 is repeated first |
| A scheduled publication was accepted and every answer is lost for 24 hours | The check of a failed publication against what is in force |
| A shipped item is taken over and published with a new name only | The kept picture object and the allowed paths below `items/` |
| The cancelling of a tournament is not possible for the moment and is repeated with the same key | The error undoes the transaction with its key |
| An exchange lies at the border of a page with 50 transactions | A page counts transactions, not entries |
| The picture of a withdrawn item is deleted | Search in the last accepted documents that were not a withdrawal |
| A picture is 639 pixels wide | The transformer never enlarges |
| A picture is cut off behind its header | The transformer reads the whole picture before Payload stores anything |
| A phone shows a picture without a smaller version | `Picture` in the web application leaves out the `source` |
| Version 3 arrives after version 4 was accepted and is refused | A conflict writes its entry before the answer |
| The transaction of an adjustment fails after the ledger was written | Ledger, answer and audit are one transaction |

## Tests

| Layer | What is observed | Data, time, isolation |
|---|---|---|
| Unit, `apps/cms` and `apps/api` | Rules of roles, state machine of publications, proof, order of versions, type of a picture | Clock as an argument |
| Contract, `tests/contract` | Schemas with the examples of the contracts, a proof signed by the CMS and checked by the API, with fixed keys | No services |
| Integration, `tests/integration` | The CMS in the process of the test, the API with its real listener, PostgreSQL and RustFS in containers | One database for each file. The clock is passed to both. For the lock of Payload only `Date` is replaced. Kinds and operations of other features use stand-ins until these exist |
| Concurrency | Two transactions, held at a known point with a lock of the test | No waiting for a time |
| Failures | A server in front of the API that loses an answer on request | |
| Infrastructure | Roles of the database, networks, no route to the internal listener, limits | Pier in a container, as today |
| Browser | Dialogs, states and kept input, with keyboard and axe | Project `desktop`. One CMS for each file |

All of it runs in a pull request. The trial and its measurement of memory do not, they run once by hand.

## Project Structure

### Documentation (this feature)

```text
specs/023-content-management/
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
    ├── publications.md
    └── admin-api.md
```

### Source Code (repository root)

```text
apps/cms/
├── src/
│   ├── config.ts                # built from arguments: database, storage, platform, clock
│   ├── payload.config.ts        # the same from the environment, for the server and the commands of Payload
│   ├── settings.ts
│   ├── server.ts                # HTTP server and the loop of publications
│   ├── administrators/          # collections, sign-in, roles, first administrator
│   ├── documents/               # one collection for each kind, version, take over
│   ├── publications/            # queue, deliver, schedule
│   ├── platform/                # proof, client of the internal listener
│   ├── pictures/
│   ├── audit/
│   ├── views/                   # players, tournaments, switches, audit
│   ├── migrations/
│   └── routes/                  # TanStack Start, from the template of Payload
apps/api/src/
├── internal-server.ts           # second listener
└── modules/administration/      # proof, definitions, commands, queries, switches, settings, audit
packages/contracts/src/
├── permissions.ts
├── publications.ts
├── admin-api.ts
└── settings-document.ts
packages/database/src/migrations/<next>-administration.ts
infrastructure/stacks/cms.yaml, infrastructure/stacks/cms-migrations.yaml, infrastructure/stacks/data.yaml, infrastructure/stacks/api.yaml, infrastructure/stacks/storage.yaml
tests/contract/src/, tests/integration/src/, tests/e2e-cms/src/, tests/infrastructure/src/
```

`apps/cms` may import `contracts` and `error-reports` only. No other part may import `apps/cms` except `tests`, and no package outside of it may depend on Payload.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| A second process beside the one deployable backend, against III of version 1.0.0 | The owner chose Payload CMS, whose panel brings its own server, dependencies and memory | Inside of the web application, its credentials and failures would share the process with every visitor. Amendment 2.0.0 allows this process |

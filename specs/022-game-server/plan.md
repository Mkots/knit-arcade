# Implementation Plan: Game Server

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

`apps/game-server` is one Node.js process that accepts WebSockets, checks tickets, keeps running sessions in memory and reports to the Platform API. Each game runs in a
worker, a child process of its own, so that it can be ended whatever its code does. Two small packages hold the play protocol and the contract of a module with its shared tests.
`apps/game-demo` starts the same server with one game and a minimal page. All phases of the [tasks](./tasks.md) are implemented. Nothing of it was released.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: `ws` 8 for WebSockets (proposed), Zod, pino, `@sentry/node`, `node:child_process`, `packages/game-tickets` of 007. `fast-check` in tests (proposed)

**Storage**: None. Running sessions are in memory and are lost with the process

**Testing**: Vitest for unit and integration tests, Playwright for the standalone demo, the infrastructure suite for the stack

**Target Platform**: A container beside the other applications on the production server. A computer of a developer for the standalone demo

**Project Type**: Server application with two shared packages

**Performance Goals**: 150 sessions. A returning player has the state within 1 second. The limits of latency under load belong to [platform-quality](../028-platform-quality/spec.md)

**Constraints**: 512 MB for the container with all workers. No access to PostgreSQL or Valkey. No personal data

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [backend](../../.specify/memory/stack.md#backend),
[games](../../.specify/memory/stack.md#games), [testing](../../.specify/memory/stack.md#testing), [production](../../.specify/memory/stack.md#production),
[quality](../../.specify/memory/stack.md#quality).
Accepted: [ADR-0002](../../.specify/memory/adr/0002-run-typescript-7-natively-on-the-active-node-js-lts.md),
[ADR-0009](../../.specify/memory/adr/0009-settle-the-virtual-economy-on-the-server.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0011](../../.specify/memory/adr/0011-enforce-architecture-with-fallow-and-quality-with-the-oxc.md),
[ADR-0014](../../.specify/memory/adr/0014-build-and-deploy-each-game-independently.md),
[ADR-0016](../../.specify/memory/adr/0016-run-production-on-one-server-with-docker-compose.md),
[ADR-0022](../../.specify/memory/adr/0022-track-errors-with-rustrak.md),
[ADR-0025](../../.specify/memory/adr/0025-deploy-the-applications-from-tags-through-pier.md).
**Proposed, needs acceptance by the owner before implementation**:
[ADR-0026](../../.specify/memory/adr/0026-run-game-rules-in-one-separate-game-server-with-a-worker-for.md),
[ADR-0027](../../.specify/memory/adr/0027-relay-the-traffic-of-games-through-the-page-of-the-platform.md),
[ADR-0028](../../.specify/memory/adr/0028-authorize-game-sessions-with-signed-tickets-and-settle-them.md),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md).

**Scale/Scope**: 3 games, 120 paid and 30 demo sessions, 1 server

## Constitution Check

The version in force is 1.0.0. The Game Server contradicts two of its rules, and the proposed amendment 2.0.0 resolves both. **Nothing of this feature may be implemented before the owner accepts the amendment.**

| Principle | Result |
|---|---|
| I. Specification First | Pass. Specification, contracts and plan precede the code |
| II. Verification Is Evidence | Pass. Three new sources of reports. The trial of workers in [research.md](./research.md) is no evidence |
| III. Modular by Capability | **Violation of 1.0.0**, which wants one deployable backend. Pass with 2.0.0, which allows one Game Server without accounts, prices and stores |
| IV. Server Authority | Pass. Rules and results are computed on a server, and only the Platform API gives them a value |
| V. Games Are Independent and Untrusted | **Violation of 1.0.0**, because the server imports the modules of games. Pass with 2.0.0 for the modules in the registry. A failed module ends no session of another game |
| VI. Strict and Explicit TypeScript | Pass. Messages, tickets, settings, reports and messages of workers are parsed with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. The only page is the tool for developers. It uses native elements |

## Design

### Parts

| Part | Task |
|---|---|
| `packages/play-protocol` | Schemas and constants of the [play protocol](./contracts/play-protocol.md). Used by server, page and load driver |
| `packages/game-module` | Types of the [module contract](./contracts/game-module.md), random numbers, and `./testing` with the shared tests |
| `apps/game-server`, server process | Connections, admission, order, limits, lost connections, offers, reports. It has no state of a game |
| `apps/game-server`, workers | One child process for each game. It has the states, runs the module and advances game time |
| `apps/game-demo` | Page and command of the standalone demo |
| `tests/counter-game` | A tiny game with client and module for tests, with commands that hang, crash, allocate and return a wrong result |

`apps/game-server/src/registry.ts` is the only list of games. It maps an identifier to the import of `@knit-arcade/<id>-server`. `startGameServer({ settings, workerEntry, games, clock })` in `server.ts` is what `main.ts`, the demo
and the tests call. A test passes the counter game and never changes the registry.

### Workers

`supervisor.ts` starts a worker for each game with `child_process.fork`:

- The entry `worker.ts` gets the identifier of its game as argument, loads this one module from the registry, checks its version, rate of steps and contract, and says `ready` with its version.
- The environment has only `NODE_ENV`, `TZ` and the identifier. The credential, the keys and the address of the Platform API stay in the server process.
- `--max-old-space-size=64` limits the heap. Memory outside of the heap is not covered by it. So the supervisor reads the resident memory of each worker once a second from
  `/proc/<pid>/statm`, and ends a worker above 128 MB. Outside of Linux this second check is off.
- Every 500 ms the supervisor sends `alive?`. Without an answer for 2 seconds, it sends `SIGKILL`, which no code can delay.
- After the exit, for whatever reason, all sessions of the game fail, and the worker starts again after 1, 2, 4, 8, 16 and then every 30 seconds. After 60 seconds without a failure
  the first pause is 1 second again. Until `ready`, admission answers `game_unavailable`.

Messages between server and worker are JSON with a Zod schema on both sides, and always name the session:

| To the worker | Answer |
|---|---|
| `create` with seed | `created` with the view |
| `command` with number and body | `applied` or `rejected`, with number |
| `pause`, `run` | none |
| `continue` | `view` |
| `finish` with the reason | `finished` with score, performance, metrics and duration |
| `drop` | none |

Without being asked, a worker sends `view`, `completed` with the result, `defeated` with `continueAllowed` and the result with which the session ends unless a continue is applied, and `session_failed`. It makes the view, turns it into text and checks its size. The server process passes this text on without parsing it.

**Case "A module runs in an endless loop"**: the answers stop, the worker is killed after 2 seconds. **Case "A module allocates memory without an end"**: the heap limit or the check of the resident memory ends it.
**Case "A module returns a performance of 1001"**: the worker checks every result with the schema of the contract, and sends `session_failed` for this session only. An exception of the module is handled in the same way.

### Memory

| Part | With 150 sessions | Greatest value before it is ended |
|---|---|---|
| Server process with 150 connections, each with at most 256 KB waiting | 101 MB, 80 MB without a session | 128 MB, of which 38 MB are waiting messages |
| Each of 3 workers | 62 MB, 59 MB without a session | 128 MB |
| Container | less than 286 MB, the sum of all four | 512 MB, only if all three workers fail in this way at the same moment |

These are resident sizes on Linux in the container with the counter game, which tests/infrastructure/src/game-server.test.ts measures. A real game keeps larger states. A fourth game needs a new calculation. If the kernel ends the whole container, the leases expire and all sessions are refunded.

### A running session

`session.ts` is a state machine without a connection to the network. The states are in the [data model](./data-model.md). It gets events (message, connection, answer of the worker, answer of the Platform API, timer) and returns actions, so that
unit tests need neither sockets nor workers.

**Admission** checks in this order: path and `Origin` (before the WebSocket is opened), `hello` within 5 seconds, form, game, major version, ticket, capacity, worker. Each refusal is `bye` with its reason. The place in the capacity is taken before anything
asynchronous happens and is given back at the end. For the network address, the server uses the last entry of `X-Forwarded-For`, which the proxy adds, and without a proxy that of the socket.

**Start of a paid session**: verify the ticket with `verifyTicket` of `packages/game-tickets` (007), remember its `jti` until it expires, report the start, wait, `create`, `welcome`. All limits of the session come from the answer to the
start and are counted from its arrival. **Case "The same ticket arrives twice at the same time"**: checking and remembering `jti` happen without a pause in between, so the second gets `ticket_used`. **Case "The Platform API does not confirm a start for 10 seconds"**:
the report is repeated until then, `create` was not called, and the page gets `unavailable`. The entry stays in `starting` for 60 seconds after the latest attempt and keeps its place in the capacity, but nothing is repeated any more.
**Case "The Platform API confirms a start after 11 seconds"**: `start.ts` looks for a waiting connection before `create`. There is none, so it creates nothing and `lease.ts` sends nothing. A new ticket, `start` or `resume`, repeats the report and then creates the game. Without one, the entry is removed, the lease of the accepted start runs out, and 007 refunds.
The same holds if the page closed the connection while it waited.

**Commands**: `commands.ts` compares `seq` with the last handled number. Equal or lower: `ack`. One more: rate, size, phase, then the worker. Higher: **case "Command 3 arrives after command 1"**, `resync` with the last view. The rate is a sliding window over the
instants of the last 30 handled commands.

**Sending**: `outbox.ts` has one place for a waiting `state`, which a newer one replaces while `bufferedAmount` is above 64 KB (**case "A client reads nothing while 200 states are made"**). `resync`, `ended` and all others are queued. More than 256 KB waiting closes the connection as lost.

**Lost connection**: the socket closes, or nothing arrived for 20 seconds. The server sends `pause`, and a timer takes the rest of `disconnectSeconds`. A return stops it and keeps the rest. If it is lost between `create` and `welcome`, the session exists and waits in the same way. Before `create` there is no game, and the rules of the start apply.
A demo is dropped. **Case "A session is resumed after the server restarted"**: the ticket is valid, the session is not in memory, so the answer is `unknown_session`, and nothing is created.

**Defeat**: the worker stops game time and sends `defeated`. If a continue is allowed in a paid session, `lease.ts` reports `awaiting_continue` at once. With an offer in the answer, the page gets `continue_offered` with `buySeconds`, and a timer of `holdSeconds` starts, which is 5 seconds longer. The answer `offer: null`, for example later than 780 seconds after the charge, or none within 10 seconds ends the session as `defeated`. It is not stopped by a
lost connection (**case "The connection is lost while a continue is offered"**). A ticket for this number leads to `continue`, `continued` and `run`. The timer ends the session as `defeated`. A ticket after that gets `continue_expired` and does not change
the result (**case "A ticket for a continue arrives after the offer ended"**).

**End**: the worker decides, because it handles all messages of a session one after the other. The server sends `finish` when the player leaves or a time is over, unless the game waits for a continue. Then it ends the session with the result of the defeat. If the worker has already sent `completed` or `defeated`, it ignores `finish`, and the first end stands. The outcome of `finish` is
`abandoned`. The result is kept for 5 minutes for a page that returns.

### Game time

In the worker, `game-clock.ts` has one timer for each session with steps. It calculates from the monotonic clock how many steps are due, makes at most 5, and moves its start by the rest (**case "The worker is 8 steps late"**: 5 steps, 3 left out). `pause` and `defeated` stop it and
keep the part of the step that has passed. Views go out after the last of several steps.

### Reports

`reports.ts` is the client for the [session reports](../007-game-sessions/contracts/session-reports.md) with its schemas from `packages/contracts`. Each request has a limit of 5 seconds and the shared pauses between repetitions.

| Case | Behaviour |
|---|---|
| "The Platform API is down for 2 minutes when a game ends" | `ended` goes to the player at once. The same `resultId` is repeated, and the lease too, for at most 15 minutes |
| "The Platform API refuses a result as implausible" | 422: the server sends `failure` with `module_crash`, logs an error and drops the session |
| "The Platform API closes a session that is still running" | 409 to a renewal: `finish` without a report, `bye` with `session_closed` |
| 409 to a result | The end was recorded elsewhere. The session is dropped, and `warn` is logged |
| 401 | `error` once a minute. New paid sessions are refused as `unavailable` |

A renewal is sent every 10 seconds for each session, spread over the interval, with a rising `sequence`. For 120 sessions these are 12 small requests in a second.

### Shutdown

On `SIGTERM` the server stops to accept, answers readiness with 503, sends `failure` with `server_shutdown` for all paid sessions without a result and repeats waiting results once, all at the same time and with 3 seconds for each request. It repeats a failed
request until 8 seconds have passed. It sends `bye` with `shutdown`, ends the workers and exits, at the latest after 9 seconds, also in the case "The Platform API does not answer during a shutdown". The leases then do the rest. The container gets 15 seconds.

### Failures

| Failure | Behaviour |
|---|---|
| Platform API down | Demos and running games go on. New paid sessions get `unavailable`. 007 waits 90 seconds after its return before it refunds because of time |
| Server process ends without a warning | All games are lost. Leases expire, and 007 refunds. Pages get `unknown_session` |
| Worker cannot start | The game is unavailable, the others work. Not ready only if no game runs |
| Valkey or PostgreSQL empty or down | No effect. This feature uses neither |

### Transition

Everything is new. Nothing in production is replaced. The order of the first release is Platform API with 007, then the Game Server, then the web application with 006. A release of the server ends open paid sessions with a refund, so it is made when few people play.
Client and module of a game agree by their major version. For a new major version, the server is released first, then the client, then the definition in the catalog. In between, that game answers `version_mismatch`.

### Production

A stack `game-server` with the public name `play.knit-arcade.win`, 512 MB, a read-only file system and no volume. It is a member of `knit-arcade-internal`, in which 007 opens the internal port of the Platform API and nothing else runs, and not of `knit-arcade-data`. Pier adds the network of the proxy, as for every routed service.
Health is `/health/live` and `/health/ready`.

| Setting | Content |
|---|---|
| `GAME_SERVER_PORT` | Port |
| `PLATFORM_ORIGINS` | Allowed origins, separated by commas |
| `INTERNAL_API_URL` | Address of the internal port of the Platform API, on which 007 takes the reports |
| `GAME_SERVER_CREDENTIAL` | Service credential of 007. Secret |
| `TICKET_PUBLIC_KEYS` | Public keys by `kid`, as JSON |
| `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `LOG_LEVEL` | As for the API |

With `demoOnly` in the call of `startGameServer`, the middle three are not needed. Only `apps/game-demo` sets it, and there is no setting for it.

### Standalone demo

`pnpm --filter @knit-arcade/<id> demo` runs `node apps/game-demo/src/main.ts <id>`. It starts the development server of the game on the port of the game (4101 Meteor Rush, 4102 Memory Grid, 4103 Dungeon Run), a Game Server with only this module and `demoOnly` on port 4111, and a page on port 4110. The page uses `packages/game-host` with the play client of 006
and passes no services, so only demo sessions are possible. The script of a game names no package, because a dependency on `game-demo` would be a cycle. All servers listen on `127.0.0.1`. No image contains `apps/game-demo`.

### Observability

One JSON line in a minute for each game, `message: "game numbers"`, with the fields that FR-020 lists. The time from a command to its state is measured in the server process from the arrival of the message to the call that sends the view, kept as a histogram with fixed borders.
Events with a line of their own: start and end of a worker, refused credential, report given up, shutdown. Lines about a session have its identifier and the game. Unexpected errors go to the error tracking with a project of their own, without messages, tickets and seeds.

## Test Strategy

| Layer | Observed | Data, time and isolation |
|---|---|---|
| Unit, `packages/play-protocol`, `packages/game-module` | Schemas, sizes, uniform and repeatable random numbers, and that the shared tests find each kind of broken module | Written examples of the contracts. Seven broken modules, one for each rule |
| Unit, `apps/game-server` | Admission, tickets, order, limits, capacity, game time, pauses, offers, ends, texts of logs | A stand-in for the worker and one for the Platform API in the process. Fake timers of Vitest, so 15 minutes take no time. Key pairs are made in the test |
| Properties, in the same suite | 1000 generated sequences of messages against a simple model of accepted commands (SC-001) | `fast-check` with a printed seed. No sockets and no workers |
| Integration, `tests/integration/src/game-server` | The real server with real child processes over WebSocket: start, resume, failures, memory, shutdown, 150 sessions | The counter game and a small HTTP stand-in for the Platform API that records requests and can be told to fail or be silent. A new server on a free port for each file. Real time, always waiting for a condition |
| End to end, `tests/e2e` | The standalone demo in the browser, without network | The counter game. Started by the test like a developer would |
| Infrastructure, tooling | Stack, networks, settings, image content, forbidden imports | As today |

The test against the real Platform API belongs to game-sessions, which needs PostgreSQL. Load on Linux belongs to platform-quality. The heap limit is tested in the integration suite. The check of the resident memory is tested in the Linux container of the infrastructure suite, because `/proc` does not exist elsewhere.

## Project Structure

### Documentation (this feature)

```text
specs/022-game-server/
├── spec.md
├── edges.md
├── scenarios.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/play-protocol.md
├── contracts/game-module.md
├── tasks.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
apps/game-server/
├── package.json             # exports ./run and ./worker
├── tsdown.config.ts         # entries main and worker
├── vitest.config.ts         # source game-server
└── src/
    ├── main.ts              # runs the games of the registry
    ├── run.ts               # settings, error reports, signals
    ├── clock.ts
    ├── config.ts
    ├── error-reports.ts
    ├── server.ts            # HTTP, WebSocket, startGameServer
    ├── play.ts              # all games and sessions, without HTTP
    ├── registry.ts          # the games
    ├── admission.ts
    ├── tickets.ts           # used tickets
    ├── start.ts             # confirmed start
    ├── demo.ts
    ├── capacity.ts
    ├── running-session.ts   # the data of a session
    ├── session.ts           # state machine
    ├── ends.ts              # outcome and the one end
    ├── interruptions.ts     # lost connections
    ├── resume.ts
    ├── offers.ts
    ├── commands.ts          # order
    ├── message-limits.ts
    ├── outbox.ts            # newest state for slow receivers
    ├── reports.ts
    ├── lease.ts
    ├── supervisor.ts
    ├── worker.ts            # entry of the child process
    ├── worker-process.ts    # loads one module and connects it, also for tests
    ├── worker-runtime.ts    # calls the module, checks its answers
    ├── worker-messages.ts
    ├── game-clock.ts
    ├── shutdown.ts
    └── numbers.ts           # health and numbers
apps/game-demo/
├── package.json
├── index.html
├── vite.config.ts           # port 4110
└── src/
    ├── main.ts              # starts game, server and page
    └── page.ts
packages/play-protocol/src/  # index.ts, client-messages.ts, server-messages.ts, limits.ts
packages/game-module/src/    # index.ts, module.ts, random.ts, testing/describe-game-module.ts
tests/counter-game/          # client, module and ./messages
tests/integration/src/game-server/
tests/e2e/src/standalone-demo.spec.ts
tests/infrastructure/src/game-server.test.ts
infrastructure/stacks/game-server.yaml
```

**Structure Decision**: One application for the server and its workers, because both are released together and share the messages between them. The play protocol and the module contract are packages, because the web application and the
games use them without the server. The demo is an application of its own, so that no production image can contain it.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| A second backend process (principle III of 1.0.0) | The owner decided on a separate server for the rules. A game that hangs must not stop payments | Rules in the Platform API share its event loop and its failures |
| The platform imports modules of games (principle V of 1.0.0) | Results must come from a server, and one server runs all games | A process that each game deploys itself needs three more services in 5.4 GB of memory |
| A child process for each game instead of a thread | FR-017 needs a worker that can always be ended | A thread ignored its memory limit and its end in the trial |

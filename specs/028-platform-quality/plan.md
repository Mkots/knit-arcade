# Implementation Plan: Platform Quality

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

> Built: phases 1 and 2 of [tasks.md](tasks.md), the release without the ephemeral store, the budgets of scripts, the tools of the laboratory, and the field measurement. The rest is designed. No load test, page measurement or simulation has run.

## Summary

Four additions to the suites that exist: properties for everything that moves value, a simulation that uses the functions of the platform, a program that plays 100 real sessions, and measurements of pages in a
laboratory and at real visits. Pull requests get small runs that prove the tools. Full runs happen when the owner starts them, and each leaves a file that says what was measured on which commit.

It also corrects the health check of the backend container, so that a release does not need the ephemeral store.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: `fast-check` 5.0.1, `lighthouse` 13.9.1, `web-vitals` 6.2.3, `ws` 8.23.4 as a client. Existing: Vitest, Playwright, Testcontainers, Zod, Kysely, Hono. See [research.md](research.md)

**Storage**: One table in PostgreSQL for the field measurement, see [data-model.md](data-model.md). Files in `reports/quality` for results. Nothing in Valkey

**Testing**: Vitest for all programs of this feature, Playwright for the field measurement in the browser

**Target Platform**: Computers of developers, GitHub Actions, and a reference environment with 4 processors and 5.4 GB. The collection runs in the Platform API

**Project Type**: Tools and tests of the workspace, with one small module of the backend

**Performance Goals**: The limits of FR-006 to FR-013

**Constraints**: At most 5 more minutes for a pull request. No run on production. The full simulation at most 90 minutes in the workflow

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web), [backend](../../.specify/memory/stack.md#backend), [data](../../.specify/memory/stack.md#data),
[testing](../../.specify/memory/stack.md#testing), [production](../../.specify/memory/stack.md#production), [quality](../../.specify/memory/stack.md#quality).
Accepted: [ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0011](../../.specify/memory/adr/0011-enforce-architecture-with-fallow-and-quality-with-the-oxc.md),
[ADR-0012](../../.specify/memory/adr/0012-develop-from-specifications-with-specknit.md).
**Accepted by the owner on 2026-12-27, after this plan was written**:
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md) for this feature,
[ADR-0026](../../.specify/memory/adr/0026-run-game-rules-in-one-separate-game-server-with-a-worker-for.md) and
[ADR-0028](../../.specify/memory/adr/0028-authorize-game-sessions-with-signed-tickets-and-settle-them.md) for the load test,
[ADR-0032](../../.specify/memory/adr/0032-record-all-value-in-one-double-entry-ledger-with-two.md) for the properties.
`web-vitals` is not named in ADR-0036. It is a small dependency of the web application for this feature alone.

**Scale/Scope**: 9 layers, 12 owners of properties, 6 types of pages, 10 000 simulated players, 100 played sessions at the same time

## Constitution Check

Checked against version 1.0.0, which was in force until 2026-12-27. The load test and the simulation of games need the Game Server, so they wait for amendment 2.0.0. Properties, page budgets and the field measurement do not.

| Principle | Result |
|---|---|
| I. Specification First | Pass. Limits and profiles are in the specification, and the programs read them from one file each |
| II. Verification Is Evidence | Pass. A small run is never shown as a full one, a file without an end is a failure, and a result expires when its sources change. The gate judges the tests of the tools, not the capacity |
| III. Modular by Capability | Pass. The collection is one module of the API. `packages/properties` has one narrow purpose. The load test and the reference players need amendment 2.0.0 |
| IV. Server Authority | Pass. Rules stay in the API, and the simulation only calls them. Valkey is not used |
| V. Games Are Independent and Untrusted | Pass with 2.0.0. Tests import server modules of games, the platform does not |
| VI. Strict and Explicit TypeScript | Pass. Result files, answers and messages are validated with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. The field measurement starts after the page is usable and changes nothing in it |

## Design

### Layers and evidence

`tests/evidence/src/layers.ts` has the nine layers with the command or the paths that each one checks. `evidence.ts` judges them. `result.ts` writes and reads the [result files](data-model.md#file-reportsqualitylayerjson).
`main.ts` is `pnpm quality:evidence --commit <commit>`:

1. For unit, contract, integration, end to end and script size, it reads the result of the workflow CI for exactly this commit on `main`, with `gh`. The commands are those of the workflow and the tasks in `specknit.toml`, from which it makes its plan. A layer whose command is in neither is `missing`.
2. For property, page laboratory, simulation and load, it takes the latest file with `size: full`. If `git diff` between its commit and the asked one names a file below the paths of the layer, the layer is `outdated`, and the file is named.
3. A layer without a file is `missing`. A file that is still `running`, `failed` or `invalid` is `failed`.
4. It prints a line for each layer and exits with 0 if the layers of step 1 are `passed`. The others inform the owner, and no release needs them.

| Layer | Paths |
|---|---|
| Property | `apps/api`, `apps/game-server`, `games/*/server`, `packages`, `tests/integration`, `tests/services`, `pnpm-lock.yaml` |
| Page laboratory | `apps/web`, `packages`, `tests/pages`, `pnpm-lock.yaml` |
| Simulation | `apps/api/src/modules`, `apps/api/src/rules.ts`, `games/*/server`, `packages/game-module`, `tests/simulation` |
| Load | `apps/api`, `apps/web`, `apps/game-server`, `games/*/server`, `packages`, `infrastructure/stacks`, `tests/load`, `pnpm-lock.yaml` |

The case "The complete simulation stopped without a report" ends in step 3, and "The Game Server changed after the last full load test" in step 2.

The workflow `nightly.yml` runs when the owner starts it: 5000 cases for each property, the full simulation, the full laboratory and the [checks that CI leaves out](../027-fast-verification/moved-checks.md). It stores `reports/quality` as the artifact `quality`, also after a
failure. It gets no secret of production. GitHub shows a failed run, and nothing else sends an alarm.

### Properties

`packages/properties` exports `checkProperty(name, { arbitrary, instant?, cases? }, check)`. It takes the number of cases from `PROPERTY_CASES` (200 by default, 40 for the whole economy), and `PROPERTY_SEED` and `PROPERTY_PATH` for a repetition. `check` gets the value and a clock that stands at a
generated or given instant. The clock is a function `() => Date` that moves only when the case moves it. `createClock(instant)` makes the same clock for other tests. A failure names the property, seed, path, instant and the shrunk value. The path does not contain which commands of a model ran, so for `fc.commands` the message also gives the seed and the number of cases, which repeat the whole search. The seed of a found defect becomes a normal example test beside the property.

Pure rules, such as the payout, have their properties next to the code of their owner. Sequences are checked once, for all owners together, in `tests/integration/src/properties`:

- `operations.ts` has a command for each operation: register, start, settle, refund, continue, refill, exchange, claim, buy back, purchase, enter a tournament, move the clock, process events, finalize a tournament and a season, rebuild a ranking. Each calls the function of the module
  with the clock of the case.
- `invariants.ts` has one check for each line of FR-004, and runs after each command. It reads through the exported functions of the modules, and only for the ledger its rows.
- `economy.property.test.ts` generates up to 50 commands for 2 to 4 players and runs them against PostgreSQL and Valkey in containers.

Each case has its own accounts and its own two months, counted from the year 2030, because seasons and tournaments are finalized for everybody. So 200 cases can share a database. The expected time is about 50 seconds for 10 000 operations. For a
run of the owner with 5000 cases it is about 80 minutes, and the generated sequences of other features need as long, so five computers share the layer.

"A rule pays twice when a result is repeated" runs the same commands with a settlement that ignores its key, and expects a failure with a seed and at most 4 commands: register, start, settle, settle.

**Concurrency**: `simultaneously.ts` sends 20 requests over 20 connections to the API in the process of the test, with a `GATEWAY_KEY` of the test, and waits for all. `concurrency.test.ts` goes through a list of all operations with an `Idempotency-Key` or an operation key. A test compares this list with the routes of the API that demand the header, so a
new operation cannot be forgotten. With one key it expects one effect and equal bodies. With different keys it checks the invariants and the limits of the operation, such as the daily limit.

### Isolation

`tests/services` starts the containers today. It gets `ownServices(suite)`, which gives each suite an own database and an own Valkey, and `refuseProduction(address)`, which throws for each name in the inventory of production and for each address that such a name has in DNS. Every
new suite and program calls it before its first connection.

### Load test

```mermaid
flowchart LR
  gen[tests/load<br/>100 players, 100 visitors] -->|pages, and /api/v1 with the cookie| web[Web with the gateway]
  gen <-->|play protocol| gs[Game Server]
  web -->|/v1 with GATEWAY_KEY| api[Platform API]
  gs --> api
  gen -.->|Docker: use, restarts, kill| env[Reference environment]
```

**Environment**: `tests/load/compose.yaml` runs the images of PostgreSQL, Valkey, API, web and Game Server on processors 0 to 3, with the memory limits of `infrastructure/stacks`. A test compares both, so they cannot drift apart. The other services of production are idle during play. Their
memory limits are left out of the 5.4 GB. Before the run, the program asks the kernel inside of each service for its processors and its memory, because not every Docker applies the processors that it accepts. `--target` names the web address, and `DOCKER_HOST` the computer of the environment. `prepare.ts` creates 130 accounts for the 100 players and the 30 of the overload, with their starting balance and a sign-in session through the functions of 003.

**Way of a request**: the generator has exactly two addresses, the web application and the Game Server. Every request for data goes through the [gateway](../003-player-identity/contracts/gateway.md) as `/api/v1/…`, with the cookie `__Host-knit_session`, and with the `Origin` of the environment if it changes
something. The Platform API answers `/v1` with 404 without `GATEWAY_KEY`, and the generator does not have this key. `environment.ts` creates a random one for each run and gives it to the web application and the API only, with `API_INTERNAL_URL` and `WEB_ORIGIN`. So the load on the web application is that of
production: 10 pages and 10 requests for data a second from visitors, and all requests of the players.

No proxy stands in front of the web application here, so all requests have the network address of the generator. This is no problem, because only signing in, registering and a reset are limited by the address, and the run does none of them. The encryption and forwarding by the proxy of production are not measured, and the report says so.

**A player** (`player.ts`): start a session with stake 10 and a new key, get the ticket, connect with the `Origin` of the platform, play, read the settled session, wait 5 to 15 seconds. The commands come from the reference player of the game, which only sees the view. Its clock gives
the rate of FR-006. How often it waits was chosen so that the mean length is that of FR-006, and a test measures this with the real rules. An empty balance leads to `/wallet/refill`.

**Phases** (`phases.ts`): 2 minutes ramp, 10 minutes steady, burst, 2 minutes steady, overload for 2 minutes, 3 minutes steady, kill, recovery up to 5 minutes. Before the burst, 30 players wait after their session and then start within one second.

**Measuring** (`samples.ts`): every planned instant and every real one is kept, so that a slow generator does not hide a slow server. The time of a command counts from the planned instant.

| Measure | How |
|---|---|
| Command | From sending to the first `ack`, `state` or `resync` with this number |
| Start | From the request to `welcome` |
| Settlement | From `ended` to the first answer of `/api/v1/game-sessions/{id}` that is settled, asked every 50 ms. A real page asks every 500 ms, so this adds about 6 requests a second to the web application and the API. They are not samples of reading data |
| Data, page | Until the last byte, with the way through the gateway |
| Processors, memory, restarts | Statistics of Docker, every second, for each of the five services. The web application counts like the others, with its own limit for memory, because it carries every request |

**Errors**: no answer within 10 seconds, which is longer than the 5 seconds of the gateway, so that its 503 is seen and counted, a broken connection that nobody caused, an answer that breaks its schema, and every status of 400 or above that is not one of the refusals below. A 404 because of a wrong key is therefore an error. `rejected` by a rule, `insufficient_balance` and `rate_limited` are refusals and are counted by their code. For "A player of the load test has 5 beads left and starts a
session", the player gets `insufficient_balance`, takes the refill and starts again.

**Overload** (`overload.ts`): 30 prepared players and 40 guests come within 10 seconds. With the pauses of FR-006, 130 players would have only about 118 sessions open on average and rarely meet the limit of 120, so nobody pauses during these 2 minutes. The run is `invalid` if no `arena_full` and no `demo_limit` or `server_full` was seen, because then nothing was tested. The guests open demos directly at the Game Server, as a page does. No proxy stands before it, so the generator writes the last entry of `X-Forwarded-For` itself and spreads the guests over 10 addresses, 4 on each. Otherwise the limit of 5 demos for each
address would decide before that of 30. Expected refusals are `arena_full` for the players, and `demo_limit` or `server_full` for the guests. They count as refusals and not as errors. The time of a refusal goes from the request, or the `hello`, to the answer. At the end, every session in the database has to be one that a player was told about, so a refused start that was charged is found. Only a start without any answer may have such a session.
The program knows every open session, and each has to end by its game or by `exit`. Any other end is counted against FR-021. With 120 paid sessions and 30 demos the Game Server has all its 150 places, so "A 31st demo asks for a place while 120 paid sessions run" happens many times. A try every 10 seconds
stays below the 10 starts within 60 seconds that an account has.

**Kill and recovery**: `docker kill --signal KILL`, then a start after 10 seconds. The program watches all sessions that were open. A started one is refunded after its lease of 60 seconds and at most 15 more, and one that had not started after 120 and at most 15 more. Both are below 150 seconds.
"The Game Server is killed 2 seconds after 10 stakes were charged" holds back the connection of 10 players to test the second kind. At the end, `reconcile.ts` compares sessions, ledger and balances (SC-001).

**Rehearsal**: `--rehearsal` runs all phases with all players in about 8 minutes, with sessions of at most 15 seconds. `--processors` names others than 0 to 3 for a smaller computer. Both show whether the program works, and their verdict is always `invalid`.

**Verdict** (`verdict.ts`): `invalid` if a limit of the environment differs, the generator runs on processors of the environment, less than 99 percent of the commands were sent within 50 ms of their plan, or the overload refused nothing. Otherwise `failed` or `passed` by the limits in `limits.ts`. So "The load generator sends 97
percent of its commands in time" is `invalid` before any limit is looked at. "The load test gets https://knit-arcade.win as its target" stops in `refuseProduction` with exit code 2.

**Small run**: 5 players of all three games, 30 seconds, a burst of 3 and a kill, with processes instead of containers for our applications. For the limits, 130 players of Memory Grid ask for a session at once, and 31 guests for a demo beside the 120 who got one. The runs with a kill wait for the real lease, so each takes about 2 minutes. Their verdict is about the program and never about capacity.

### Simulation

`apps/api/src/rules.ts` is a second entry of the package, `@knit-arcade/api/rules`. It exports the pure functions that the modules already have: payout, price of a continue, refill, stitches of a session and a day, `multiplierOfLevel`, XP and levels, rewards of a level, quests, tiers, calendar and buying back,
order of boosters, `ITEM_PRICES`, `XP_AMOUNTS`, `levelForXp`, exchange, places and prizes. It contains no logic. The simulation has no rule of its own, and the comparison with the platform below shows a deviation.

- `profiles.ts` has the table of FR-017, `limits.ts` that of FR-019. Nothing else has these numbers.
- `random.ts`: each player has an own stream from seed and number, with `nextInt` of `packages/game-module`. So a changed number does not move the luck of other players. Poisson and normal numbers are built from it.
- `day.ts`: calendar, quests, sessions one after the other, exchange, shop, in this order. The clock moves with each session, so boosters work as on the platform.
- `account.ts`: what the platform does with an account, step by step in the order of its modules. It asks `rules.ts` for the numbers that a run can change, and the platform for all others.
- `season.ts` with `tournament.ts` and `achievements.ts`: weekly tournaments of the 10 groups, end of the season, multipliers, achievements of the season.
- `book.ts`: a double-entry book in memory for both currencies. After each season its sum has to be zero and has to explain each balance.
- `measures.ts` and `report.ts`: measures by profile, season and seed.
- `worker.ts`, `run-jobs.ts` and `main.ts`: seeds, changed numbers and exploitations in several threads, and the command.
- `variants.ts`: the changed numbers and the exploitations of FR-020. An exploitation compares the same 200 optimizers with and without it.

**A session**: choose the game and the stake, pay, draw a performance, perhaps buy a continue, then payout, stitches and XP in the order of the settlement. A defeat is assumed for a performance below 500, and a continue then draws a gain between 0 and 334, below which it does not pay for
itself. An optimizer buys one only if the expected gain is higher. This is a rough picture of a continue and named in the report.

"A player with 9 beads and a used refill wants to play": the smaller stakes and the refill fail, a regular, heavy or optimizing player exchanges, and if the balance is still below the smallest stake, the day ends and the wish counts as not fulfilled.

**Achievements**: the first set of 012 with its permanent ones, four seasonal ones, and in each season two time-limited ones for the first seven days with the conditions of Opening Week, one for each of two games. This is the limit of six. Tiers, stitches, boosters and XP come from the functions of 012, 014
and 011.

**Reference players**: each game offers three programs for its module in `games/<id>/server/src/reference-players.ts`. `reference-games.ts` plays 1000 sessions for each game directly with the module, without a server.

**Verdict**: every measure in each judged season with each seed. "Nine of ten seeds meet a limit" is therefore a failure, with seed, season and measure. A small run judges nothing about the economy. Its tests use a payout that is ten times too high to prove that a limit can fail.

**The same as the platform**: `simulation-agreement.test.ts` plays 35 days of one scripted player with fixed performances through the modules on PostgreSQL and through the simulation, and compares beads, stitches, XP, level, items and boosters after each day. Tournaments are left out, because they need other players. `finalize` of the fixtures closes the season until 026 does it.

**Simplifications**: every player confirms the address at once, the shop always has something that nobody owns yet, and sessions follow each other every 4 minutes. A tournament counts in the season in which it ends. A provoked failure is a cancelled session before each real one.

### Pages

`apps/web/src/features/web-vitals/page-type.ts` gives each route its type. A test goes through the generated tree of routes and fails for one without a type, so "A new page has no type" is noticed in the unit tests of the web application.

| Type | Routes |
|---|---|
| `lobby` | `/` |
| `game` | `/games`, `/games/{id}` |
| `tournament` | `/tournaments`, `/tournaments/{id}` |
| `editorial` | `/pages/{slug}` |
| `play` | `/play/{id}` |
| `player` | All others, such as `/profile`, `/players/{nickname}`, `/rankings`, `/season`, `/loyalty`, `/sessions`, `/sessions/{id}`, `/progress`, `/shop`, `/wallet`, `/rewards`, `/account`, `/settings`, `/sign-in` |

`tests/pages` starts the built applications with prepared content: 3 games, 5 banners with real sizes of pictures, 3 tournaments, 100 ranked players, one signed-in player. `measure.ts` runs Lighthouse five times for each page and device and takes the median of each measure, so "One of five runs of the
lobby takes 6 seconds" changes nothing if the other four are fast. `budgets.ts` has the tables of FR-012 and FR-013. Pages behind a sign-in get the cookie of the prepared player. The score for search engines is only judged for pages that 024 marks as indexable. The game in the frame of the play page is replaced by an
empty one, because its files are not part of the budget. The laboratory starts only after its machine reached a fixed score in a short calculation; the score is in the report.

`scripts.ts` reads the list of scripts for each route, which the build leaves for the server, and adds the compressed sizes for the first view. A kilobyte has 1000 bytes. It runs in the workflow CI after the build.

Routes that answer without a page, such as `/sitemap.xml`, `/robots.txt`, `/live`, `/api/$` and `/test/*`, are named in a list of exceptions beside the types. The types start with the first pages of 005, so that every later page gets its type when it is added.

### Correction of the economy

After the full simulation, `docs/design/economy.md` gets a section with one proposal for each broken limit or paying exploitation: the measure, the changed number, and its effect in a run with this number alone. The owner decides. The feature that owns the number then raises the revision of its requirement, changes code and tests, and economy.md
follows. The full simulation runs again. This repeats until every limit is met or the owner accepts a broken one in writing.

### Release without the ephemeral store

The container of the API is checked with `/health/ready` today, which needs Valkey. While Valkey is down, a release and a rollback would fail although the API can serve, and an unhealthy container may lose its visitors. The [new check](contracts/container-check.md) `/health/serving` uses the existing check of the database in
`apps/api/src/modules/health` and does not ask Valkey. The health check in `infrastructure/stacks/api.yaml` changes. An older release has its older definition in its tag, so a rollback to one from before this change still needs Valkey. The runbook says so. The check of production after a release fails while Valkey is down,
which does not return the release.

Docker gives a new container the lowest free address of the network, which is that of Valkey while Valkey is down. The store could then never start again. So every container in the network of the stores gets a fixed address: the API
`10.87.10.10`, the jobs `.11`, the migrations `.12` and a task on demand `.13`. Pier keeps the form `data: { ipv4_address: … }` on one line, as its source of version 1.10.0 shows.

### Field measurement

The [contract](contracts/http-api.md) and the [table](data-model.md) say what is sent and stored.

- **Browser**: `apps/web/src/features/web-vitals/measure.ts` loads `collect-visit.ts` with `web-vitals` when the page is idle. That keeps a value for each measure, and sends the unsent ones with `sendBeacon` when the page is hidden. It never throws, never waits and never repeats. This covers "A visitor leaves before any interaction" and "The
  collection answers with an error".
- **Platform API**: `/v1/web-vitals` is behind `GATEWAY_KEY` like all of `/v1`. The module `web-vitals` with `routes.ts`, `message-rate.ts`, `count-values.ts` and `delete-old.ts`. Its route stands before the one that reads the sign-in session, so it never knows a player. The limit of 60 messages is a counter in the memory of the process for each value of `x-client-address`, which the [gateway](../003-player-identity/contracts/gateway.md) sets, reset every minute, and at most 10 000 addresses. If there are more, new ones share one counter. There is one API process, so
  no store is needed. For "A sender sends 61 messages in a minute", the last one gets 429 before the body is read.
- **Transaction**: one statement, no other lock. A failure loses this message and nothing else.
- **Report**: `pnpm infra:web-vitals` runs the task `web-vitals` in the image of the jobs, like a backup on demand. It reads the table with a read-only transaction and answers with JSON, which the operation prints as a table.

### Failures

| Failure | Effect |
|---|---|
| PostgreSQL is down | The collection answers 503, and pages work. The Platform API does not become less ready because of it |
| Valkey is empty or down | No effect on this feature. The API can still be released, because its container check does not ask Valkey |
| Restart of the Platform API | Counters of addresses start again. The deletion runs at the start |
| A heavy run is killed | Its file stays `running` and counts as failed |
| The reference environment is missing | The layer load stays `missing`. Nothing replaces it |

### Transition

Nothing of today is removed. The suites get a new package for properties, and three suites are added as sources to `specknit.toml`: `load`, `simulation` and `pages`. They hold the tests of the tools with small runs. The migration only adds a table.

### Observability

Each run prints a line for each measure and writes its file. The Platform API logs the number of refused messages of the field measurement once an hour, without addresses, and never a value.

## Test Strategy

| Layer | What is observed | Data | Time | Isolation |
|---|---|---|---|---|
| Unit | Percentiles, ranges, medians, verdicts, types of pages, evidence, schedule of the load | Small lists written in the test | Passed as an argument | No store |
| Integration | Properties, 20 simultaneous requests, counting and deletion of field values, agreement of simulation and platform | Created through the functions of the modules | Clock of each case | Own database and Valkey for the suite, own accounts and months for the case |
| Simulation, small | Shares and habits, equal reports, a broken limit, an empty balance | 500 players, one seed | Simulated | Memory |
| Load, small | Whole games, burst, overload, kill, reconciliation, invalid runs | 10 prepared accounts | Real time. Waits for conditions, never for a duration | Own containers and ports |
| Pages, small | One page and one run, then prepared results of Lighthouse for the verdicts | Prepared content | Real | Own containers and ports |
| End to end, on `desktop` and `phone` | Message of a real visit, and a page while the collection fails | Prepared content | Waits for the request | Recorded requests of the page |

The tests of the limits use prepared samples: one that meets each limit exactly, and one that misses it by the smallest step. Capacity, speed and balance themselves are only shown by the full runs.

## Project Structure

### Documentation (this feature)

```text
specs/028-platform-quality/
├── spec.md  edges.md  scenarios.md  plan.md  research.md  data-model.md  quickstart.md  tasks.md
├── checklists/requirements.md
└── contracts/{http-api,container-check}.md
```

### Source Code (repository root)

```text
packages/properties/src/{index,check-property,clock}.ts
packages/contracts/src/web-vitals.ts
packages/database/src/migrations/<next>-web-vitals.ts
apps/api/src/rules.ts
apps/api/src/modules/health/{serving,routes}.ts
infrastructure/stacks/api.yaml
docs/infrastructure/deployment.md
apps/api/src/modules/web-vitals/{index,routes,message-rate,count-values,delete-old}.ts
apps/web/src/features/web-vitals/{measure,collect-visit,page-type}.ts
infrastructure/jobs/src/web-vitals.ts
infrastructure/operations/src/web-vitals.ts
tests/evidence/src/{index,layers,result,evidence,main}.ts
tests/services/src/{index,containers,own-services,refuse-production}.ts
tests/integration/src/properties/{operations,invariants}.ts, economy.property.test.ts
tests/integration/src/{simultaneously.ts,concurrency.test.ts,isolation.test.ts,web-vitals.test.ts,web-vitals-report.test.ts,agreement-fixture.ts,simulation-agreement.test.ts}
tests/simulation/src/{profiles,limits,rules,random,instant,account,achievements,tournament,day,season,book,measures,report,variants,reference-games,worker,run-jobs,main}.ts
tests/load/compose.yaml
tests/load/src/{environment,conditions,prepare,games,player,population,visitors,phases,overload,recovery,samples,watch-services,resources,limits,verdict,reconcile,report,conclude,main}.ts
tests/pages/src/{content,measure,budgets,scripts,verdict,main}.ts
tests/e2e/src/web-vitals.spec.ts
.github/workflows/nightly.yml
```

**Structure Decision**: Each heavy tool is a package below `tests/`, as the other suites are. `packages/properties` is outside of it, because the API and the games use it in their own unit tests and may not import from `tests/`. In `fallow.toml`, `tests` gets the additional zones `web`, `game-module`, `play-protocol`, `properties` and
the server modules of the games.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| None | | |

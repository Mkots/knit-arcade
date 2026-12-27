# Design of the Product

The index of everything that is designed and not built yet. It covers the whole product from the first visit to the turn of a season. The first two features,
[001](../../specs/001-engineering-foundation/spec.md) and [002](../../specs/002-production-infrastructure/spec.md), exist, and this design builds on them.

> **State**: designed on 2026-12-27, up to and including the tasks. There is no code, no test, no simulation and no load run for it. No person has reviewed it, so `Reviewed`
> is `no` in every scenario. All numbers of the economy are hypotheses until the simulation of 028 has judged them.

## Start here

| Question | Page |
|---|---|
| What do the words mean, who owns which data, what may call what? | [Foundations](foundations.md) |
| How much of everything, and why? | [Economy](economy.md) |
| Which interfaces exist, and who owns them? | [Contract registry](contracts.md) |
| What did the owner decide, and what did the design choose? | [Decisions](decisions.md) |
| What happens in the eight flows that cross many features? | [Flows](flows.md) |
| What is built first, and what can be built at the same time? | [Implementation graph](implementation-graph.md) |

## Features

| Feature | Content | Requirements | Edge cases | Scenarios | Tasks | Documents |
|---|---|---|---|---|---|---|
| [003 player-identity](../../specs/003-player-identity/spec.md) | Accounts, sign-in, email, deletion | 25 | 19 | 54 | 68 | [plan](../../specs/003-player-identity/plan.md), [research](../../specs/003-player-identity/research.md), [data](../../specs/003-player-identity/data-model.md), [edges](../../specs/003-player-identity/edges.md), [scenarios](../../specs/003-player-identity/scenarios.md), [tasks](../../specs/003-player-identity/tasks.md), [check](../../specs/003-player-identity/quickstart.md) |
| [004 player-profile](../../specs/004-player-profile/spec.md) | Public profile, appearance, statistics | 21 | 15 | 41 | 33 | [plan](../../specs/004-player-profile/plan.md), [research](../../specs/004-player-profile/research.md), [data](../../specs/004-player-profile/data-model.md), [edges](../../specs/004-player-profile/edges.md), [scenarios](../../specs/004-player-profile/scenarios.md), [tasks](../../specs/004-player-profile/tasks.md), [check](../../specs/004-player-profile/quickstart.md) |
| [005 game-catalog](../../specs/005-game-catalog/spec.md) | Definitions of games, catalog, page and launch of a game | 23 | 17 | 45 | 65 | [plan](../../specs/005-game-catalog/plan.md), [research](../../specs/005-game-catalog/research.md), [data](../../specs/005-game-catalog/data-model.md), [edges](../../specs/005-game-catalog/edges.md), [scenarios](../../specs/005-game-catalog/scenarios.md), [tasks](../../specs/005-game-catalog/tasks.md), [check](../../specs/005-game-catalog/quickstart.md) |
| [006 game-integration](../../specs/006-game-integration/spec.md) | Play page, methods for games, purchases inside of a game | 23 | 21 | 44 | 46 | [plan](../../specs/006-game-integration/plan.md), [research](../../specs/006-game-integration/research.md), [edges](../../specs/006-game-integration/edges.md), [scenarios](../../specs/006-game-integration/scenarios.md), [tasks](../../specs/006-game-integration/tasks.md), [check](../../specs/006-game-integration/quickstart.md) |
| [007 game-sessions](../../specs/007-game-sessions/spec.md) | Stake, tickets, result, payout, refund, events | 24 | 26 | 53 | 63 | [plan](../../specs/007-game-sessions/plan.md), [research](../../specs/007-game-sessions/research.md), [data](../../specs/007-game-sessions/data-model.md), [edges](../../specs/007-game-sessions/edges.md), [scenarios](../../specs/007-game-sessions/scenarios.md), [tasks](../../specs/007-game-sessions/tasks.md), [check](../../specs/007-game-sessions/quickstart.md) |
| [008 wallet](../../specs/008-wallet/spec.md) | Two currencies, ledger, start grant, refill | 23 | 16 | 41 | 41 | [plan](../../specs/008-wallet/plan.md), [research](../../specs/008-wallet/research.md), [data](../../specs/008-wallet/data-model.md), [edges](../../specs/008-wallet/edges.md), [scenarios](../../specs/008-wallet/scenarios.md), [tasks](../../specs/008-wallet/tasks.md), [check](../../specs/008-wallet/quickstart.md) |
| [009 loyalty](../../specs/009-loyalty/spec.md) | Stitches for playing | 21 | 14 | 38 | 49 | [plan](../../specs/009-loyalty/plan.md), [research](../../specs/009-loyalty/research.md), [data](../../specs/009-loyalty/data-model.md), [edges](../../specs/009-loyalty/edges.md), [scenarios](../../specs/009-loyalty/scenarios.md), [tasks](../../specs/009-loyalty/tasks.md), [check](../../specs/009-loyalty/quickstart.md) |
| [010 currency-exchange](../../specs/010-currency-exchange/spec.md) | Stitches into beads | 17 | 14 | 31 | 23 | [plan](../../specs/010-currency-exchange/plan.md), [research](../../specs/010-currency-exchange/research.md), [data](../../specs/010-currency-exchange/data-model.md), [edges](../../specs/010-currency-exchange/edges.md), [scenarios](../../specs/010-currency-exchange/scenarios.md), [tasks](../../specs/010-currency-exchange/tasks.md), [check](../../specs/010-currency-exchange/quickstart.md) |
| [011 progression](../../specs/011-progression/spec.md) | XP, levels and their rewards | 22 | 15 | 36 | 37 | [plan](../../specs/011-progression/plan.md), [research](../../specs/011-progression/research.md), [data](../../specs/011-progression/data-model.md), [edges](../../specs/011-progression/edges.md), [scenarios](../../specs/011-progression/scenarios.md), [tasks](../../specs/011-progression/tasks.md), [check](../../specs/011-progression/quickstart.md) |
| [012 achievements](../../specs/012-achievements/spec.md) | Achievements in three tiers | 22 | 15 | 40 | 34 | [plan](../../specs/012-achievements/plan.md), [research](../../specs/012-achievements/research.md), [data](../../specs/012-achievements/data-model.md), [edges](../../specs/012-achievements/edges.md), [scenarios](../../specs/012-achievements/scenarios.md), [tasks](../../specs/012-achievements/tasks.md), [check](../../specs/012-achievements/quickstart.md) |
| [013 daily-quests](../../specs/013-daily-quests/spec.md) | Three quests a day | 22 | 18 | 45 | 41 | [plan](../../specs/013-daily-quests/plan.md), [research](../../specs/013-daily-quests/research.md), [data](../../specs/013-daily-quests/data-model.md), [edges](../../specs/013-daily-quests/edges.md), [scenarios](../../specs/013-daily-quests/scenarios.md), [tasks](../../specs/013-daily-quests/tasks.md), [check](../../specs/013-daily-quests/quickstart.md) |
| [014 daily-rewards](../../specs/014-daily-rewards/spec.md) | Calendar, boosters, bundles of rewards | 24 | 15 | 44 | 53 | [plan](../../specs/014-daily-rewards/plan.md), [research](../../specs/014-daily-rewards/research.md), [data](../../specs/014-daily-rewards/data-model.md), [edges](../../specs/014-daily-rewards/edges.md), [scenarios](../../specs/014-daily-rewards/scenarios.md), [tasks](../../specs/014-daily-rewards/tasks.md), [check](../../specs/014-daily-rewards/quickstart.md) |
| [015 shop](../../specs/015-shop/spec.md) | Items, shop, collection | 22 | 15 | 43 | 37 | [plan](../../specs/015-shop/plan.md), [research](../../specs/015-shop/research.md), [data](../../specs/015-shop/data-model.md), [edges](../../specs/015-shop/edges.md), [scenarios](../../specs/015-shop/scenarios.md), [tasks](../../specs/015-shop/tasks.md), [check](../../specs/015-shop/quickstart.md) |
| [016 leaderboards](../../specs/016-leaderboards/spec.md) | Rankings of the season and of games | 20 | 19 | 37 | 36 | [plan](../../specs/016-leaderboards/plan.md), [research](../../specs/016-leaderboards/research.md), [data](../../specs/016-leaderboards/data-model.md), [edges](../../specs/016-leaderboards/edges.md), [scenarios](../../specs/016-leaderboards/scenarios.md), [tasks](../../specs/016-leaderboards/tasks.md), [check](../../specs/016-leaderboards/quickstart.md) |
| [017 game-storage](../../specs/017-game-storage/spec.md) | Saved document of a game | 14 | 13 | 28 | 24 | [plan](../../specs/017-game-storage/plan.md), [research](../../specs/017-game-storage/research.md), [data](../../specs/017-game-storage/data-model.md), [edges](../../specs/017-game-storage/edges.md), [scenarios](../../specs/017-game-storage/scenarios.md), [tasks](../../specs/017-game-storage/tasks.md), [check](../../specs/017-game-storage/quickstart.md) |
| [018 meteor-rush](../../specs/018-meteor-rush/spec.md) | Game: dodge meteors, collect stars | 24 | 15 | 43 | 69 | [plan](../../specs/018-meteor-rush/plan.md), [research](../../specs/018-meteor-rush/research.md), [data](../../specs/018-meteor-rush/data-model.md), [edges](../../specs/018-meteor-rush/edges.md), [scenarios](../../specs/018-meteor-rush/scenarios.md), [tasks](../../specs/018-meteor-rush/tasks.md), [check](../../specs/018-meteor-rush/quickstart.md) |
| [019 memory-grid](../../specs/019-memory-grid/spec.md) | Game: find pairs | 23 | 15 | 40 | 72 | [plan](../../specs/019-memory-grid/plan.md), [research](../../specs/019-memory-grid/research.md), [data](../../specs/019-memory-grid/data-model.md), [edges](../../specs/019-memory-grid/edges.md), [scenarios](../../specs/019-memory-grid/scenarios.md), [tasks](../../specs/019-memory-grid/tasks.md), [check](../../specs/019-memory-grid/quickstart.md) |
| [020 dungeon-run](../../specs/020-dungeon-run/spec.md) | Game: turn-based dungeon | 24 | 19 | 47 | 66 | [plan](../../specs/020-dungeon-run/plan.md), [research](../../specs/020-dungeon-run/research.md), [data](../../specs/020-dungeon-run/data-model.md), [edges](../../specs/020-dungeon-run/edges.md), [scenarios](../../specs/020-dungeon-run/scenarios.md), [tasks](../../specs/020-dungeon-run/tasks.md), [check](../../specs/020-dungeon-run/quickstart.md) |
| [021 tournaments](../../specs/021-tournaments/spec.md) | Tournaments with entries and prizes | 24 | 14 | 44 | 76 | [plan](../../specs/021-tournaments/plan.md), [research](../../specs/021-tournaments/research.md), [data](../../specs/021-tournaments/data-model.md), [edges](../../specs/021-tournaments/edges.md), [scenarios](../../specs/021-tournaments/scenarios.md), [tasks](../../specs/021-tournaments/tasks.md), [check](../../specs/021-tournaments/quickstart.md) |
| [022 game-server](../../specs/022-game-server/spec.md) | Server for the rules of all games | 24 | 16 | 43 | 59 | [plan](../../specs/022-game-server/plan.md), [research](../../specs/022-game-server/research.md), [data](../../specs/022-game-server/data-model.md), [edges](../../specs/022-game-server/edges.md), [scenarios](../../specs/022-game-server/scenarios.md), [tasks](../../specs/022-game-server/tasks.md), [check](../../specs/022-game-server/quickstart.md) |
| [023 content-management](../../specs/023-content-management/spec.md) | Administration and publication | 24 | 24 | 49 | 61 | [plan](../../specs/023-content-management/plan.md), [research](../../specs/023-content-management/research.md), [data](../../specs/023-content-management/data-model.md), [edges](../../specs/023-content-management/edges.md), [scenarios](../../specs/023-content-management/scenarios.md), [tasks](../../specs/023-content-management/tasks.md), [check](../../specs/023-content-management/quickstart.md) |
| [024 lobby-content](../../specs/024-lobby-content/spec.md) | Lobby, banners, editorial pages, search engines | 24 | 17 | 41 | 60 | [plan](../../specs/024-lobby-content/plan.md), [research](../../specs/024-lobby-content/research.md), [data](../../specs/024-lobby-content/data-model.md), [edges](../../specs/024-lobby-content/edges.md), [scenarios](../../specs/024-lobby-content/scenarios.md), [tasks](../../specs/024-lobby-content/tasks.md), [check](../../specs/024-lobby-content/quickstart.md) |
| [025 app-shell](../../specs/025-app-shell/spec.md) | Theme, navigation, states, texts | 25 | 16 | 50 | 65 | [plan](../../specs/025-app-shell/plan.md), [research](../../specs/025-app-shell/research.md), [data](../../specs/025-app-shell/data-model.md), [edges](../../specs/025-app-shell/edges.md), [scenarios](../../specs/025-app-shell/scenarios.md), [tasks](../../specs/025-app-shell/tasks.md), [check](../../specs/025-app-shell/quickstart.md) |
| [026 seasons](../../specs/026-seasons/spec.md) | Months, closing, multiplier | 24 | 18 | 47 | 50 | [plan](../../specs/026-seasons/plan.md), [research](../../specs/026-seasons/research.md), [data](../../specs/026-seasons/data-model.md), [edges](../../specs/026-seasons/edges.md), [scenarios](../../specs/026-seasons/scenarios.md), [tasks](../../specs/026-seasons/tasks.md), [check](../../specs/026-seasons/quickstart.md) |
| [028 platform-quality](../../specs/028-platform-quality/spec.md) | Properties, load, simulation, page budgets | 24 | 17 | 41 | 63 | [plan](../../specs/028-platform-quality/plan.md), [research](../../specs/028-platform-quality/research.md), [data](../../specs/028-platform-quality/data-model.md), [edges](../../specs/028-platform-quality/edges.md), [scenarios](../../specs/028-platform-quality/scenarios.md), [tasks](../../specs/028-platform-quality/tasks.md), [check](../../specs/028-platform-quality/quickstart.md) |
| **Sum** | | **563** | **423** | **1065** | **1291** | |

Requirements count functional requirements and success criteria. Edge cases are the accepted ones. Scenarios are the lines that apply. The number 027 belongs to another
piece of work about the speed of the checks.

## What the owner decided

- **The constitution**: [version 2.0.0](../../.specify/memory/constitution.md#amendment-200) is in force since the owner merged the pull request with this design on
  2026-12-27. It allows the Game Server and the content management as separate processes.
- **Decision records**: the owner accepted all of these on 2026-12-27, with "I accept all ADRs" in the chat of the project:
  - [ADR-0026](../../.specify/memory/adr/0026-run-game-rules-in-one-separate-game-server-with-a-worker-for.md): Run game rules in one separate Game Server with a worker for each game
  - [ADR-0027](../../.specify/memory/adr/0027-relay-the-traffic-of-games-through-the-page-of-the-platform.md): Relay the traffic of games through the page of the platform
  - [ADR-0028](../../.specify/memory/adr/0028-authorize-game-sessions-with-signed-tickets-and-settle-them.md): Authorize game sessions with signed tickets and settle them in the Platform API
  - [ADR-0029](../../.specify/memory/adr/0029-manage-content-and-operations-with-payload-cms-4-in-its-own.md): Manage content and operations with Payload CMS 4 in its own process
  - [ADR-0030](../../.specify/memory/adr/0030-publish-from-the-cms-as-versioned-commands-of-the-platform.md): Publish from the CMS as versioned commands of the Platform API
  - [ADR-0031](../../.specify/memory/adr/0031-keep-accounts-in-the-platform-api-and-their-sessions-in-a.md): Keep accounts in the Platform API and their sessions in a host-only cookie
  - [ADR-0032](../../.specify/memory/adr/0032-record-all-value-in-one-double-entry-ledger-with-two.md): Record all value in one double-entry ledger with two currencies
  - [ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md): Connect modules with transaction participants and an outbox
  - [ADR-0034](../../.specify/memory/adr/0034-use-utc-and-close-seasons-only-when-nothing-is-open.md): Use UTC and close seasons only when nothing is open
  - [ADR-0035](../../.specify/memory/adr/0035-send-email-through-smtp-from-a-durable-queue.md): Send email through SMTP from a durable queue
  - [ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md): Add property-based tests, simulations and load tests to the layers
  - [ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md): Localize with typed catalogs and the functions of the platform
- **The checks of CI**: a requirement that is only designed is listed in the head of its specification, and everything else needs code and tests. See
  [CONTRIBUTING.md](../../CONTRIBUTING.md#take-a-designed-feature-into-implementation).
- **Payload CMS 4** is a beta. The trial passed, and the owner accepted `4.0.0-beta.15` for production on 2026-12-27. Another beta needs a new decision.

## What waits for the owner

Nothing below is decided by this design. A feature that needs one of these names it in its plan.

- **A provider for email** that speaks SMTP, and the records SPF, DKIM and DMARC of the domain.
- **Memory of the server**: the limits of all processes add up to 4.8 GB of 5.4 GB. The load test shows whether this is enough.
- **An environment for the full load test** with 4 processors and 5.4 GB.
- **Original artwork**: the mascot, 17 items, the pictures of the games and of the calendar.
- **Texts for privacy and terms**, which 024 drafts and the owner approves.

## State of the checks

Run on 2026-12-27 with Specknit 0.6.0, on the documents of this design.

| Check | Exit | Result |
|---|---|---|
| `specknit lint` | 0 | No errors |
| `specknit trace` | 1, expected | 810 items. The 247 items from before the design are still ok. The 563 new requirements miss only their code and tests: no broken reference, duplicate, cycle or wrong revision |
| `specknit trace --feature …`, 25 features | 1 each, expected | Only code and tests are missing |
| `specknit edges --feature … --json`, 25 features | 1 each, expected | Every case waits for its test and has a task. None is unresolved, none needs another look |
| `specknit tasks waves --feature …`, 25 features | 0 each | No problems |
| `specknit stack` | 0 | The stack document is still true |
| Links and anchors in all documents | 0 broken | Checked with a script |

**What was not done**: no code, no product tests, no load runs and no simulation. Agents that did not write the features read the eight [flows](flows.md) in two rounds. This is no review by a
person.

## Rules for this folder

- A number of the economy has one row in [economy.md](economy.md) and one requirement in its feature. Change both together.
- A payload is written in the contract of its owner and nowhere else.
- When a feature is built, its state in this index moves to the [roadmap](../roadmap.md).

# Implementation Graph

In which order the features can be built, what blocks what, and which files several of them change. The tasks of each feature name the same prerequisites in detail.

> **State**: a plan. Nothing of it is built. Read [what waits for the owner](README.md#what-waits-for-the-owner) first.

## Two kinds of dependency

- **Development** (solid arrow): the code cannot be written or tested in a useful way before the other part exists.
- **Run time** (dotted arrow): the finished product needs both, but work can start with a stand-in that follows the contract. The stand-in is named under
  "Prerequisites" in the tasks of the feature.

Two features depend on each other at run time in some places, for example accounts and wallet. Their parts are therefore ordered as stages, and the graph of the stages has no
cycle. A stage is a set of phases in the `tasks.md` of its feature.

## Graph

```mermaid
flowchart TD
  D{{"Decisions of the owner"}}

  subgraph W1["Wave 1: foundations"]
    s025["025 app shell"]
    s003a["003 A: accounts, gateway, sign-in"]
    s007a["007 A: outbox, tickets"]
    s022a["022 A: server, protocol, modules"]
    s028a["028 A: properties, clocks, isolation"]
    s023a["023 A: trial of Payload, receiver of publications"]
  end

  subgraph W2["Wave 2: first demo"]
    s008["008 wallet"]
    s005a["005 A: catalog, launch, publication"]
    s006a["006 A: play page, demo"]
    s022b["022 B: standalone demo"]
    s019a["019 A: Memory Grid as a demo"]
    s026a["026 A: seasonOf, definition"]
    s003b["003 B: reset, email, data"]
  end

  subgraph W3["Wave 3: first paid game"]
    s007b["007 B: charge, settlement, refund"]
    s006b["006 B: purchases, saved game"]
    s019b["019 B: paid session"]
    s015["015 shop and items"]
    s018["018 Meteor Rush"]
    s020["020 Dungeon Run"]
    s017["017 game storage"]
  end

  subgraph W4["Wave 4: reasons to come back"]
    s014["014 calendar, boosters, bundles"]
    s011["011 XP and levels"]
    s009["009 stitches"]
    s010["010 exchange"]
    s023b["023 B: roles, support, schedule, switches"]
    s024["024 lobby and pages"]
    s025b["025 B: own state, notice of the operator"]
    s005b["005 B: search engines, end of the file"]
  end

  subgraph W5["Wave 5: goals and competition"]
    s016["016 rankings"]
    s012["012 achievements"]
    s013["013 quests"]
    s021["021 tournaments"]
    s004["004 profile"]
  end

  subgraph W6["Wave 6: turn of the month and evidence"]
    s026b["026 B: closing, multiplier"]
    s028b["028 B: load, simulation, budgets"]
  end

  D --> s025 & s003a & s007a & s022a & s028a & s023a
  s007a --> s022a
  s003a --> s008 & s003b & s017 & s026a
  s028a --> s008
  s022a --> s006a & s019a & s018 & s020
  s006a --> s019a & s022b
  s022b --> s019a
  s022b -.-> s018 & s020
  s025 --> s005a & s006a
  s005a -.-> s019a
  s023a -.-> s005a & s026a & s015
  s008 -.-> s003b
  s007a -.-> s003b

  s007a & s008 --> s007b
  s005a -.-> s007b
  s022a -.-> s007b
  s006a & s007b --> s006b
  s006b & s007b & s019a --> s019b
  s008 --> s015
  s006b -.-> s018 & s020
  s017 -.-> s006b & s020

  s008 & s015 --> s014
  s007b & s014 & s026a --> s011
  s007b & s026a --> s009
  s014 -.-> s009
  s008 & s015 --> s010
  s023a --> s023b
  s023b -.-> s003b
  s025 --> s025b
  s003a & s008 & s014 & s024 -.-> s025b
  s024 -.-> s016 & s021
  s026a -.-> s024
  s003b & s007b & s008 & s011 & s021 -.-> s023b
  s005a & s025 --> s024
  s024 --> s005b
  s023a & s011 & s013 & s014 & s021 -.-> s024

  s011 --> s016 & s012 & s013
  s007b --> s021
  s005a & s015 --> s004
  s005a -.-> s021 & s016
  s021 -.-> s009 & s011 & s012 & s004
  s004 -.-> s016 & s021
  s012 -.-> s004

  s011 & s016 & s021 & s009 --> s026b
  s026b -.-> s016
  s018 & s019b & s020 --> s028b
  s005b & s024 & s025b --> s028b
  s009 & s010 & s012 & s013 & s021 & s026b --> s028b
```

## Waves

Everything inside of a wave can be built at the same time by different people or agents, except for the [shared files](#shared-files).

| Wave | Work | Blocked by | Ready when |
|---|---|---|---|
| 0 | Decisions of the owner. The trial of Payload may run before, outside of the product | | The records 0026 to 0037 and constitution 2.0.0 are decided |
| 1 | [025](../../specs/025-app-shell/tasks.md) without T022, T024 to T027, T037 and T044. [003](../../specs/003-player-identity/tasks.md) phases 1 to 4. [007](../../specs/007-game-sessions/tasks.md) phases 1 and 2, the outbox first and then the tickets. [022](../../specs/022-game-server/tasks.md) phases 1 to 7. Its check of tickets comes after the package of 007. [028](../../specs/028-platform-quality/tasks.md) phases 1 and 2, and its container check that does not need Valkey (T061, T062). [023](../../specs/023-content-management/tasks.md) phases 1 to 3 | Wave 0. 003 and 025 do not need constitution 2.0.0 | A player can sign in through the gateway, a fixture game runs in the Game Server, an event reaches a consumer once |
| 2 | [008](../../specs/008-wallet/tasks.md). [005](../../specs/005-game-catalog/tasks.md) phases 1 to 5. [006](../../specs/006-game-integration/tasks.md) phases 1 to 3 and 5, then 022 phases 8 and 9. [019](../../specs/019-memory-grid/tasks.md) phases 1 to 6. Stage A of [026](../../specs/026-seasons/tasks.md) (T001 to T009 and T025 to T047, without T041 and T042). The rest of 003, whose T065 replaces the stand-in for the switches only after phase 7 of 023. 028 phase 3 starts with 008 and grows with every feature that moves value, and its kinds of pages (T039, T041) start with 005 | 003 A, 022 A, 025, 028 A | **Milestone 1**: a guest plays a demo of Memory Grid inside of the platform. The books of the wallet balance under concurrent debits |
| 3 | 007 phases 3 to 9. 006 phases 4, 6, 7 and 8. 005 phase 7. The rest of 019. [015](../../specs/015-shop/tasks.md). [018](../../specs/018-meteor-rush/tasks.md), [020](../../specs/020-dungeon-run/tasks.md) and [017](../../specs/017-game-storage/tasks.md) | 008, 005, 006 A | **Milestone 2**: a player pays for Memory Grid, gets the payout, buys a continue, and gets everything back after a crash of the Game Server |
| 4 | [014](../../specs/014-daily-rewards/tasks.md), then [011](../../specs/011-progression/tasks.md). [009](../../specs/009-loyalty/tasks.md). [010](../../specs/010-currency-exchange/tasks.md). [024](../../specs/024-lobby-content/tasks.md), then 005 phases 6 and 8, T041 and T042 of 026, and the rest of 025 (its user story 2 needs 014). The rest of 023 | 007 B, 008, 015, 026 A | **Milestone 3**: a session grants XP, a level with its bundle and stitches, which the player exchanges or spends |
| 5 | [016](../../specs/016-leaderboards/tasks.md), [012](../../specs/012-achievements/tasks.md), [013](../../specs/013-daily-quests/tasks.md), [021](../../specs/021-tournaments/tasks.md), [004](../../specs/004-player-profile/tasks.md) | 011, 007 B, 015 | **Milestone 4**: a tournament of three players ends, pays the pool and appears in the profiles |
| 6 | Stage B of 026 (T010 to T024) and its polish, before the first end of a month with real players. The rest of 028 | 011, 016, 021, 009, and the three games | **Milestone 5**: a month closes with a booster, an open game and a tournament in it. The simulation and the load test give a verdict, and coefficients are corrected |

**Critical path**: decisions, 003 A, 008, 007 B, 011, 016 and 021, 026 B, 028 B. A delay there moves the end. 015 and 014 lie directly beside it, because the bundle of a level
needs both. The games, the lobby and the content management have slack.

## The first scenario from end to end

1. **Demo**: 022 A, 006 A and 019 A with the game from `infrastructure/games/local.json`. No account, wallet, catalog in the database or CMS is needed.
2. **Paid**: 003 A, 008 and 007 B are added. One test pays, plays, wins, loses the answer, and repeats it.
3. **Failure**: the same test ends the Game Server in the middle and expects the refund.
4. **Then in parallel**: 018 and 020 are connected through the same contracts, while 009, 011 and 014 add themselves to the settlement.

Step 1 proves the riskiest new part, the path of commands through the page, before any value depends on it.

## Integration points

| Point | Owner | Added by | Checked by |
|---|---|---|---|
| `SettlementParticipant` | 007 | 009, 011, 021 in this order | A settlement with all participants, and one that throws |
| `SessionStartGuard` | 007 | 021 | A start in the last millisecond of a tournament |
| `AccountParticipant` | 003 | Every module with data of players | Creation, export and deletion with all modules |
| Outbox | 007 | 004, 009, 011, 012, 013, 016, 026 | Repeated and reordered delivery |
| `DefinitionKind` | 023 | 005, 011 to 015, 021, 024, 026 | The same document from the CMS and from the shipped set |
| `ClosingCondition` | 026 | 007, 021 | A month with an open session and an open tournament |
| Registry of modules | 022 | 018, 019, 020 | A crash of one module beside a running game |
| Kinds of pages | 028 | 005, 024, 025 | The page budgets |

## Shared files

Two branches that change one of these conflict, or break each other without a conflict. Merge them one after the other, and run `pnpm check` after each merge.

| File | Changed by | Rule |
|---|---|---|
| `packages/database/src/migrate.ts`, `packages/database/src/migrations/`, `packages/database/src/generated/types.ts` | Every feature with a table | The number of a migration is taken when the branch is merged. The types are generated again after each merge, never merged by hand |
| The composition root of `apps/api` | Every module | One line for each module. The order of participants is the one in [foundations](foundations.md#transactions) |
| `packages/contracts/src/index.ts` | Every feature with a contract | One file for each feature, one line in the index |
| `packages/game-protocol`, `packages/game-sdk` | 006, 017 | 006 owns them |
| `apps/web/src/routes/`, and the generated tree of routes | Every feature with a page | One file for each route. The tree is generated again |
| Catalogs of texts, navigation | 025, every page | One file of texts for each feature |
| `apps/game-server/src/registry.ts` | 018, 019, 020 | One line for each game |
| `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `specknit.toml`, `fallow.toml`, `tests/e2e/playwright.config.ts` | Most features. The games, 006, 022, 023 and 028 change several of them | One branch at a time |
| `turbo.json`, `.env.example`, `.github/workflows/` | 003, 005, 007, 018 to 020, 022 to 025, 028 | One branch at a time |
| `infrastructure/` | 003, 005, 007, 018 to 020, 022 to 024, 028 | One branch at a time |
| `specs/001-engineering-foundation/spec.md` | 006 raises FR-020, 024 moves the code of FR-007 | The revision rises together with its code and tests |

# Feature Specification: Platform Quality

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Implemented. Review by a person is open

**Input**: The brief of the owner: one server carries 100 people who play at the same time, pages have budgets for Core Web Vitals and
Lighthouse, and the economy is checked with properties, simulations and load tests.

> The first full simulation broke two limits. After the [corrections](../../docs/design/economy.md#corrections) of two numbers, the second one met all of them. The full load test met every limit on
> 2026-12-28, see [the runs](research.md#full-load-runs). The descriptions of players are hypotheses.

## Goal and Scope

The owner can tell before a release whether the platform carries its players, whether its pages are fast, and whether its economy stays in balance. Each answer
comes from a run that can be repeated.

**In scope**: the layers of tests and when each one runs, rules for time, randomness and data in tests, properties of everything that moves value, the load test, the
budgets of pages, the measurement of pages at real visitors, and the simulation of the economy.

**Out of scope**, with the owner of the rule:

| Topic | Owner |
|---|---|
| The rules and numbers of the economy | The features named in the [economy model](../../docs/design/economy.md) |
| How many sessions may be open, refunds, time limits of a session | 007 game-sessions, 022 game-server |
| How a page is built to be fast, accessible and findable | 005 game-catalog, 024 lobby-content, 025 app-shell |
| The rules of a game and the design of its balance | 018 meteor-rush, 019 memory-grid, 020 dungeon-run |
| Checks of the running production, backups, error reports | 002 production-infrastructure |
| Monitoring with alarms and dashboards, more than one server, recognising programs that play | Nobody. Not planned |

**Actors**: a *developer* changes the platform or a game. The *owner* publishes releases and decides about numbers of the economy. An *operator* runs load tests and reads the
field measurements. *Visitors*, guests and players alike, only take part in the field measurement.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Trust everything that moves value (Priority: P1)

A developer changes a rule of the economy and learns within the checks of the pull request if any order of operations creates, loses or doubles value.

**Why this priority**: A mistake with balances reaches every player and is hard to take back. The checks have to exist before the first feature with value is finished.

**Independent Test**: Put a deliberate mistake into a copy of a rule, such as a repeated payout, and see that a property fails and shows a short example.

**Acceptance Scenarios**:

1. **Given** correct rules, **When** the properties run, **Then** all of them hold for every generated sequence.
2. **Given** a rule that pays twice when it is repeated, **When** the properties run, **Then** one fails and prints its seed and the shortest sequence found.
3. **Given** a printed seed, **When** a developer runs the property with it, **Then** the same failure appears.

---

### User Story 2 - Know that 100 players fit (Priority: P1)

An operator runs the load test against a copy of production and gets a clear result for 100 people who play at the same time.

**Why this priority**: The owner fixed this number for one server. Without a measurement it is a hope.

**Independent Test**: Run the load test against an isolated environment with the limits of production and read the report.

**Acceptance Scenarios**:

1. **Given** the reference environment, **When** 100 players play for 10 minutes, **Then** every limit for time, errors and resources is met.
2. **Given** the same load, **When** the Game Server is killed, **Then** every open session is refunded or settled, and play goes on after its return.
3. **Given** 100 playing people, **When** 30 more want to play and 40 ask for a demo, **Then** everybody above the limits is refused without a charge, and nobody who plays loses the session.
4. **Given** the address of production, **When** somebody starts the load test, **Then** it stops before the first request.

---

### User Story 3 - Judge the economy before players do (Priority: P2)

The owner sees what the rules do to thousands of simulated players over several seasons and compares it with fixed limits.

**Why this priority**: The numbers were only checked by hand. Correcting them after the launch takes something away from players.

**Independent Test**: Run the simulation twice with the same seed, compare the reports, and check each limit in them.

**Acceptance Scenarios**:

1. **Given** the rules of the platform, **When** the simulation ran, **Then** the report shows each measure, its limit and if it is met.
2. **Given** a payout that is raised far too much, **When** the simulation runs, **Then** it fails and names the measure that broke.
3. **Given** the same seed and rules, **When** the simulation is repeated, **Then** the report is equal.

---

### User Story 4 - Keep pages fast (Priority: P2)

A developer learns that a change makes a page too heavy or too slow before it is released.

**Why this priority**: Pages get slower in small steps that nobody notices one by one.

**Independent Test**: Add a large script to one page and see that the check names the page, the budget and the measured value.

**Acceptance Scenarios**:

1. **Given** a page within its budget, **When** it is measured on both classes of devices, **Then** the check passes.
2. **Given** a page whose scripts exceed the budget, **When** the pull request is checked, **Then** it fails and names page, budget and size.

---

### User Story 5 - See how real visitors experience pages (Priority: P3)

An operator sees whether real visits meet the targets, without knowing anything about a visitor.

**Why this priority**: A laboratory does not have the phones and networks of visitors. It needs visitors first, so it comes last.

**Independent Test**: Visit pages, send known values, and compare the report with the values.

**Acceptance Scenarios**:

1. **Given** enough visits in 28 days, **When** the operator asks for the report, **Then** each type of page and class of device has its values and a verdict.
2. **Given** the collection does not answer, **When** a visitor uses a page, **Then** nothing changes for them.

---

### Edge Cases

- A property fails only for a rare sequence: its seed and the shortest sequence found are printed, so that it can be repeated (FR-002, FR-004).
- A test runs a second before midnight in UTC or at the end of a month: the result does not change, because the test sets the time (FR-002).
- Two suites run at the same time: neither sees data of the other (FR-003).
- The same operation arrives 20 times at once: it has one effect, and all answers agree (FR-005).
- A complete run was interrupted or left no report: it counts as failed, not as missing information (FR-001).
- A release changes the Game Server after the last load test: the old result is shown as outdated (FR-001).
- The load generator itself is too slow: the run is invalid and neither passed nor failed (FR-011).
- The load test gets the address of production: it refuses before the first request (FR-011).
- A player of the load test is refused for a rule, for example because the balance is empty: the refusal is expected and no error, and the player goes on with the free refill (FR-006, FR-008).
- 30 players start in the same second: all start within the time limit, and nobody is charged twice (FR-009).
- The Game Server is killed while sessions were charged and had not started: they are refunded as well (FR-010).
- 130 players want a paid session at the same time: those above the limit of 007 are refused before a charge, and all others play on (FR-021).
- A 31st demo asks for a place while 120 paid sessions run: it is refused with the reason, and no session ends because of it (FR-021).
- The backend is released or returned to an earlier release while the ephemeral store is down: it succeeds (FR-022).
- The database is down during a release of the backend: the release fails, and the release before returns (FR-022).
- A page is measured once with an unusual delay: the median of five runs decides (FR-012).
- A page belongs to no type in the table: the check fails until a type is assigned (FR-012).
- A browser cannot measure one of the values: the others are sent, and the missing one is not replaced by zero (FR-014).
- A visitor closes the page early: the values known by then are sent once (FR-014).
- Somebody sends invented, too large or far too many field values: malformed and excessive ones are refused, and no page is affected (FR-014).
- A type of page has few visits: the report says that there is not enough data and gives no verdict (FR-016).
- A simulated player has no beads left: the player chooses a smaller stake, takes the refill, exchanges stitches or stops for the day, as the profile says (FR-017).
- One seed meets a limit and another one does not: the run has not passed (FR-019).
- A limit is met today and breaks with a small change of a number: the report names this number (FR-020).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Layers and their moments

`req:platform-quality/fr-001#2`

Every check MUST belong to one layer of this table and MUST run at its moments. One command MUST show for a commit the result of each layer. A missing, interrupted or failed run MUST be shown as such. A run on an
earlier commit MUST only count while nothing that it checked has changed since. A release needs the automatic part of every layer. A complete run that only the owner starts informs them, and MUST NOT decide about a merge or a release.

| Layer | Question | Automatically, complete before a merge | Only when the owner starts it |
|---|---|---|---|
| Unit | Does one rule calculate correctly? | yes | |
| Property | Does a rule hold for all inputs? | 200 cases each, 40 of the whole economy | 5000 cases each |
| Contract | Do both sides of an interface agree? | yes | |
| Integration | Does it work with the real stores, also at the same time? | yes | |
| End to end | Can a visitor do it on a desktop and on a phone? | yes | more devices and longer samples |
| Script size | Do scripts stay in their budget? | yes | |
| Page laboratory | Do pages stay in their budget? | small run | full run |
| Simulation | Does the economy stay in balance? | small run | full run |
| Load | Do 100 players fit? | small run | full run, and a small one with real leases |

A small run only proves that the tool works. It MUST NOT be reported as evidence for the speed of pages, for capacity or for the balance of the economy.

Needs: impl, test, test:platform-quality/fr-001-missing, test:platform-quality/fr-001-outdated

#### FR-002: Repeatable time and chance

`req:platform-quality/fr-002#1`

A test whose result depends on time or chance MUST set both. A failure MUST print the seed and the time that were used, and running with them on the same commit MUST give the same result. Load tests and page measurements are exempt from
equal results, because they measure real durations.

Needs: impl, test

#### FR-003: Isolated data

`req:platform-quality/fr-003#1`

Each suite MUST create its own data in stores that belong to this run, MUST pass in any order and next to other suites, and MUST NOT use data or addresses of production.

Needs: impl, test

#### FR-004: Properties of value

`req:platform-quality/fr-004#1`

Each of these properties MUST be checked with generated sequences of up to 50 operations, in the number of cases of FR-001. A failure MUST print the shortest failing sequence that was found. The numbers in the rules are those of the feature that owns them.

| Owner | Property |
|---|---|
| 008 wallet | Each ledger transaction adds up to zero in each currency. Each balance equals the sum of its postings. No balance of a player is ever below zero |
| 007 game-sessions | A paid session is closed exactly once, by a settlement or a refund. A refund returns exactly what was paid. A payout never exceeds its maximum and never falls when the performance rises |
| 009 loyalty | Stitches are never negative, never fall when the spend rises, and are only granted for settled sessions, active days and finalized tournaments. A later top-up gives exactly the difference |
| 010 currency-exchange | Both currencies change together or not at all, the daily limit is never exceeded, and no sequence turns beads back into stitches |
| 011 progression | XP only grows within a season. The level depends on the sum of XP and not on its parts. Each level is rewarded once in a season |
| 012 achievements | Each tier is granted once, and never without the tiers below it |
| 013 daily-quests | A completed quest is rewarded once, and progress of one day never counts for another |
| 014 daily-rewards | Each day of the calendar is granted once, whether claimed or bought back. Intervals of boosters of the same kind never overlap |
| 015 shop | An item is owned at most once, and what was paid equals its price |
| 016 leaderboards | A ranking that was rebuilt equals the one that grew step by step |
| 021 tournaments | The prizes add up to exactly the entries, or all entries are returned. The places do not depend on the order in which results arrived |
| 026 seasons | Finalizing twice changes nothing, and a multiplier always stays in its range |

Needs: impl, test, test:platform-quality/fr-004-defect, req:wallet/fr-003#*

#### FR-005: Properties under concurrency

`req:platform-quality/fr-005#1`

For each operation of a player that moves value, 20 simultaneous requests with the same operation key MUST have one effect and agreeing answers. 20 simultaneous requests with different keys MUST leave a state that some order one after
another could have produced. Both MUST be checked against the real stores.

Needs: impl, test, req:wallet/fr-007#*

#### FR-006: Load of 100 players

`req:platform-quality/fr-006#1`

The load test MUST keep 100 signed-in players in paid sessions as in this table, and at the same time 100 visitors who each send one request every 5 seconds, half of them for pages and half for data.

| Game | Players | Commands of a player | Mean length of a session |
|---|---|---|---|
| Meteor Rush | 40 | 10 a second | 75 seconds |
| Memory Grid | 40 | 1 every 2 seconds | 100 seconds |
| Dungeon Run | 20 | 1 a second | 240 seconds |

A player MUST wait 5 to 15 seconds between two sessions, evenly distributed. The load MUST rise for 2 minutes and then stay for 10 minutes. The players MUST use the same interfaces as a browser and play by the rules of the games.
Together this is about 440 commands a second and one settlement a second.

Needs: impl, test, req:game-server/fr-007#*

#### FR-007: Response times under load

`req:platform-quality/fr-007#1`

In the 10 steady minutes, at most these times MUST be measured over all samples.

| Measure | 95th percentile | 99th percentile |
|---|---|---|
| From a command to the first answer of the Game Server that contains its effect | 100 ms | 200 ms |
| Reading data | 150 ms | 400 ms |
| Starting a paid session, from the request to the first state | 500 ms | 1000 ms |
| Settling a session, from the message of its end to the readable settlement | 300 ms | 800 ms |
| Answer with a rendered page | 400 ms | 900 ms |

All times MUST be measured at the load generator, which is in the same network as the environment.

Needs: impl, test

#### FR-008: Errors and resources under load

`req:platform-quality/fr-008#1`

In the 10 steady minutes, fewer than 0.1 percent of all requests and commands MUST fail. A refusal that a rule demands is no failure and MUST be counted separately. The mean use of the processors MUST stay at or below 70 percent of 4 processors, every service
MUST stay within its memory limit, and no service may restart.

Needs: impl, test, test:platform-quality/fr-008-refusal

#### FR-009: Burst of starts

`req:platform-quality/fr-009#1`

The load test MUST hold back 30 of the 100 players and let them start a paid session within the same second, while the other 70 play on. All 30 MUST get their first state within 3 seconds, each MUST be charged once, and one minute after the burst the limits of FR-007 MUST be met
again.

Needs: impl, test, req:game-sessions/fr-001#*

#### FR-010: Recovery under load

`req:platform-quality/fr-010#1`

The load test MUST kill the Game Server without a warning during full load. Within 150 seconds after that, every session that was open MUST be settled or refunded. Within 30 seconds after the Game Server is ready again, a player without an open session MUST be able to start one. Within 5
minutes, all 100 players MUST play again within the limits of FR-007.

Needs: impl, test, test:platform-quality/fr-010-charged, req:game-sessions/fr-017#*

#### FR-011: Valid load tests

`req:platform-quality/fr-011#1`

A load test MUST refuse to start against an address of production. It MUST only count as evidence when the tested environment has the processor and memory limits of production, the load generator has processors of its own, and the generator sent at least 99 percent of the planned commands within
50 ms of their planned time. The report MUST name the commit, the seed, the environment with its type of processor, the limits, each measure with its limit, and the verdict: passed, failed or invalid.

Needs: impl, test, test:platform-quality/fr-011-production, test:platform-quality/fr-011-slow

#### FR-012: Budgets of pages

`req:platform-quality/fr-012#1`

Every page that visitors can open MUST belong to one type of this table and MUST be measured with prepared content. The median of five runs MUST meet the budget on a phone and on a desktop.

| Type of page | Largest contentful paint, phone / desktop | Lighthouse performance, phone / desktop | Transferred on the first visit, phone |
|---|---|---|---|
| Lobby | 2.5 s / 1.5 s | 85 / 95 | 900 KB |
| Catalog and page of a game | 2.5 s / 1.5 s | 85 / 95 | 800 KB |
| Profile, rankings, season, loyalty, sessions, progress, shop, wallet, account and all other pages | 2.5 s / 1.5 s | 85 / 95 | 600 KB |
| Tournament | 2.5 s / 1.5 s | 85 / 95 | 600 KB |
| Editorial page | 2.0 s / 1.2 s | 90 / 98 | 400 KB |
| Play page, without the files of the game | 2.5 s / 1.5 s | 80 / 90 | 600 KB |

On all types, the total blocking time MUST be at most 200 ms on a phone and 100 ms on a desktop, the cumulative layout shift at most 0.1, and the Lighthouse scores for accessibility and best practices at least 95. The score for search engines MUST be at least 95 on pages that may
be indexed. A phone is measured with 1.6 Mbit/s, a round trip of 150 ms and a processor slowed down four times, a desktop with 10 Mbit/s and a round trip of 40 ms.

Needs: impl, test, test:platform-quality/fr-012-median, test:platform-quality/fr-012-unassigned

#### FR-013: Budgets of scripts

`req:platform-quality/fr-013#1`

The compressed scripts that a page needs for its first view MUST stay within 170 KB for an editorial page, 220 KB for the play page without the files of the game, and 200 KB for every other type of page. A pull request that exceeds a budget MUST fail and name the page, the budget
and the size.

Needs: impl, test

#### FR-014: Field measurement

`req:platform-quality/fr-014#1`

Pages MUST measure largest contentful paint, interaction to next paint and cumulative layout shift at real visits, and MUST send each value at most once for a page view. The platform MUST refuse a message that is malformed, larger than 4 KB or names an unknown type of page, and more
than 60 messages a minute from one sender. A failure of the measurement MUST NOT delay, change or break a page.

Needs: impl, test, test:platform-quality/fr-014-partial, test:platform-quality/fr-014-rate, test:platform-quality/fr-014-failure

#### FR-015: No personal data in the field measurement

`req:platform-quality/fr-015#1`

A stored field measurement MUST contain nothing but the day, the type of page, the class of device (phone or desktop), the measure and a count for each range of values. It MUST NOT contain or be linked to an account, a nickname, a network address, a full page address, a cookie or the name of
the browser. It MUST be deleted after 90 days.

Needs: impl, test

#### FR-016: Verdict on real visits

`req:platform-quality/fr-016#1`

One command MUST show the range of values that contains the 75th percentile of the last 28 complete days for each type of page and class of device. The targets are 2.5 seconds for the largest contentful paint, 200 ms for interaction to next paint and 0.1 for the cumulative layout shift, and it MUST be exact whether a target is met. With fewer than 200 values, it MUST
say that there is not enough data and give no verdict.

Needs: impl, test, test:platform-quality/fr-016-few

#### FR-017: Simulated players

`req:platform-quality/fr-017#1`

A full simulation MUST have 10 000 players over 4 consecutive seasons, of which the last 3 are judged, and MUST run with 10 fixed seeds. A small one has 500 players, 1 season and 1 seed. The players MUST follow these profiles.

| Profile | Share | Active days | Sessions on an active day, mean | Usual stake | Mean performance | Paid continues after a defeat | Use of stitches |
|---|---|---|---|---|---|---|---|
| New: starts on a random day of any season | 10 % | 40 % | 5 | smallest | 350, rising to 480 over 50 sessions | 2 % | shop |
| Casual | 48 % | 43 % | 4 | half smallest, half second smallest | 450 | 2 % | shop |
| Regular | 30 % | 86 % | 10 | second smallest | 500 | 5 % | shop, exchange when beads are short |
| Heavy | 10 % | 97 % | 40 | second largest | 575 | 10 % | exchange first, then shop |
| Optimizer | 2 % | 100 % | 40 | largest that the balance allows | 750 | only with an expected gain | whatever returns most |

The number of sessions MUST follow a Poisson distribution. The performance MUST follow a normal distribution, cut off at 0 and 1000, with a standard deviation of 80 between players and 180 between the sessions of a player. A player who cannot pay the usual stake MUST take the next smaller one, then the free
refill, and stop for the day when both fail. A regular player with fewer than 200 beads MUST exchange up to 5000 stitches at once.

On each active day, a player MUST claim the reward of the calendar and get the daily quests, which are fulfilled by the simulated sessions alone. 60 percent of the sessions MUST be in the favourite game of the player and 20 percent in each of the others. The income from achievements MUST be
part of the simulation: the first set of 012 achievements, and in each season as many time-limited ones as its limit allows, with the conditions of its example. Only an optimizer MUST buy back missed days, and only when that returns more than it costs.

The players MUST be in 10 groups of 1000, each with its own weekly tournament for one game and the middle entry. Regular players, heavy players and optimizers MUST enter it with a chance of 30, 60 and 100 percent when they may and can pay.

Needs: impl, test, test:platform-quality/fr-017-broke, req:achievements/fr-011#*, req:achievements/fr-020#*

#### FR-018: Simulation of the real rules

`req:platform-quality/fr-018#1`

The simulation MUST calculate with the same rules and numbers that the platform uses, and MUST NOT contain a copy of them. After each simulated season it MUST confirm that all value adds up as in FR-004.

Needs: impl, test

#### FR-019: Limits of the economy

`req:platform-quality/fr-019#1`

A full simulation MUST only pass if every measure meets its limit in each judged season with each seed. The report MUST show every measure for each profile, also those that passed.

| Measure | Limit |
|---|---|
| Wish to play that at least the smallest stake or the refill can pay for | New, casual and regular players 99 %, heavy players 95 % of all intended sessions |
| Growth of all beads of players in a season, without starting balances and bonuses for an address, per active player | at most 1000 |
| Median balance of regular players at the end of a season | 100 to 3000 |
| Median level at the end of a season | Casual 5 to 12, regular 14 to 25, heavy 25 to 55 |
| Regular players who own at least one item from the shop after their first season | at least 80 % |
| Loss of regular players through tournaments in a season, entries minus prizes, mean of those who entered | at most 300 beads |
| XP of a season that goes to the 10 % of players with the largest balances at its start | at most 50 % |
| Median performance of the reference players of each game | 400 to 600 |

The report MUST also show without a limit which part of the prizes went to the 10 % of participants who won most, because three prizes for each tournament make this part large by design.

The reference players of a game are programs that play its real rules with three levels of skill in equal parts, in 1000 sessions for each game.

Needs: impl, test, test:platform-quality/fr-019-seed, req:meteor-rush/fr-021#*, req:dungeon-run/fr-021#*

#### FR-020: Sensitivity and exploitation

`req:platform-quality/fr-020#1`

A full run MUST repeat the simulation with one seed while each of these numbers alone is 20 percent higher and 20 percent lower: payout, price of a continue, stitches and XP for spend, XP needed for a level, beads of a level, stitches of quests, stitches of the calendar, stitches of achievements, rate of the exchange, and mean performance of all
players. The report MUST name each number whose change breaks a limit of FR-019. The run MUST fail if the first limit, the wish to play, breaks. It MUST also fail if provoking failures, emptying the balance for the refill, or buying back days without a booster gives optimizers on average more in a season than the
same players have without it. Stitches MUST count at the rate of the exchange for this.

Needs: impl, test

#### FR-021: Overload

`req:platform-quality/fr-021#1`

After the steady time, the load test MUST for 2 minutes add 30 players, so that 130 try to hold a paid session, and 40 guests who each try to hold a demo and come from 10 network addresses. During this time players MUST NOT wait between two sessions, and whoever is refused MUST try again every 10 seconds. Every start above a limit of 007 game-sessions or 022 game-server MUST be
refused within 1 second, with its reason and without a charge. No open session may end because of the overload, and no service may restart. One minute after the extra players and guests are gone, the limits of FR-007 MUST be met again. A run in which no paid session or no demo was refused MUST be invalid.

Needs: impl, test, test:platform-quality/fr-021-demo, req:game-sessions/fr-005#*, req:game-server/fr-009#*

#### FR-022: Release without the ephemeral store

`req:platform-quality/fr-022#1`

A release, a rollback and a restart of the backend MUST succeed while the ephemeral store is down, if the database answers. The check that decides about the container MUST therefore only depend on the backend and the database. The readiness of 001 engineering-foundation MUST stay as it is and go on naming the missing
store. If the database does not answer, a release MUST fail and the release before MUST return.

Needs: impl, test, test:platform-quality/fr-022-database

### Correcting the Model

A failed limit is a finding about the numbers, never a reason to change the limit in the same step.

1. Find the measure and the profile, and repeat the run with the printed seed.
2. Decide if the description of the players or a rule of the economy is wrong. Players are corrected with evidence, such as measured sessions after the launch.
3. Change one number at a time, starting with those that FR-020 names for this measure, and prefer the feature that owns it.
4. Run the full simulation again with all seeds.
5. The owner decides about the change. It becomes a new revision of the requirement that owns the number, and the [economy model](../../docs/design/economy.md) follows.

After the first complete season with at least 100 active players, the profiles are compared with measured totals and corrected.

### Key Entities

- **Layer**: A kind of check with its question and the moments at which it runs.
- **Property**: A statement that has to hold for every generated sequence of operations.
- **Load run**: One execution of the load test, with its environment, seed, measures and verdict.
- **Budget**: The limit of one measure for one type of page and class of device.
- **Type of page**: A group of pages with the same budgets. Every page belongs to exactly one.
- **Field measurement**: Counts of values of one day, one type of page, one class of device and one measure.
- **Profile**: The assumed behaviour of one group of simulated players.
- **Simulation run**: The seasons of all simulated players with one seed, with its measures and verdict.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: No value lost under load

`req:platform-quality/sc-001#1`

After a load test with burst, overload and killed Game Server, every paid session is closed exactly once, the ledger adds up to zero, and every balance equals its postings.

Needs: test

#### SC-002: Same seed, same report

`req:platform-quality/sc-002#1`

Two simulations with the same commit and seed give identical measures and the same verdict.

Needs: test

### Outcomes Checked by Hand

- **Capacity**: before the first release with paid sessions, one full load run on the reference environment passes, and the operator keeps its report with the release.
- **Balance**: before the same release, one full simulation passes with all seeds, or the owner accepts each broken limit in writing.
- **Real visits**: three months after the launch, the lobby and the page of a game meet all three targets of FR-016 on phones.
- **Time of checks**: the additions of this feature make the checks of a pull request at most 5 minutes longer.

## Assumptions

- The reference environment is isolated and has 4 processors and 5.4 GB of memory, as the production server. It is a virtual machine on a Mac of the owner, which must do nothing else during a run. Another type of processor is allowed and named in the report, but it makes the result
  weaker evidence for production.
- The accounts of the load test and their sign-in sessions are prepared in the reference environment before the run. The starting balance is enough for it, so no limit and no balance is changed for the test.
- All 100 players of the load test have paid sessions, because these cost more than demo sessions. Demo sessions only take part in the overload.
- The proxy of production, with its encryption, is not part of the reference environment. Its use of the processors has to be seen in production.
- Laboratories cannot measure interaction to next paint without a person. The total blocking time stands in for it there.
- The shares, stakes and skills of the profiles are guesses. No data of players exists.
- The simulation leaves out agreements between several accounts of one person. The [economy model](../../docs/design/economy.md#known-weaknesses) names this as a known weakness.
- The first line of the response times includes the short way through the network, which makes the measurement stricter than one inside of the Game Server.
- The page around a game, which relays commands in the browser, is not part of the load test. 006 game-integration limits its delay.
- A page view begins with loading a document. What happens after a change of the page without loading counts for the type of the first page.
- The privacy page of 024 lobby-content mentions the field measurement.

## Clarifications

### Session 2026-12-27

- Q: Does a pull request run the load test and the full simulation? → A: No, only small runs that prove the tools work. (decided by the design, delegated by the owner)
- Q: Where may a load test run? → A: Only in an isolated environment with the limits of production, never on production. (decided by the design, delegated by the owner)
- Q: Are the 100 players in addition to people who only look at pages? → A: Yes, 100 visitors come on top. (decided by the design, delegated by the owner)
- Q: Does the burst exceed 100 players? → A: No. 30 of the 100 wait and then start together, so that the limit of open sessions of 007 is not what is measured. (decided by the design, delegated by the owner)
- Q: What is overload in the test? → A: 130 players and 40 guests for 2 minutes, which is above the limits of 120 paid sessions and 30 demos. (decided by the design, delegated by the owner)
- Q: May the backend be released while the ephemeral store is down? → A: Yes. The check of the container only asks for the database, and the readiness stays as it is. (decided by the design, delegated by the owner)
- Q: Who corrects a number of the economy after a failed limit? → A: This feature proposes it, the owner decides, and the feature that owns the number changes it. (decided by the design, delegated by the owner)
- Q: Who collects the field measurement? → A: The platform itself, as daily counts without any reference to a visitor. (decided by the design, delegated by the owner)
- Q: What happens if a limit of the economy fails? → A: The numbers are corrected by the procedure above, and the limits stay. (decided by the design, delegated by the owner)
- Q: Which income from achievements is simulated? → A: The first set and as many time-limited achievements as a season may have, because that is the largest income that the rules allow. (decided by the design, delegated by the owner)
- Q: Is there a limit for the concentration of prizes? → A: No. Three prizes for each tournament are a decision of the owner, so the share is only reported. The loss of regular players has a limit instead. (decided by the design, delegated by the owner)
- Q: Does missing evidence stop a release by itself? → A: No. The command shows it, and the owner decides. The checks that a release needs stay those of 002. (decided by the design, delegated by the owner, and confirmed by the owner in [issue 64](https://github.com/Mkots/knit-arcade/issues/64) on 2026-12-28)
- Q: How many players does the simulation need? → A: 10 000 with 10 seeds, so that even the smallest profile has 200 players in each run. (decided by the design, delegated by the owner)

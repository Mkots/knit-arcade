# Feature Specification: Achievements

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Implemented. Review by a person is open

**Input**: The brief of the owner: achievements for the whole platform, in tiers, for seasons and for a limited time, with points and
temporary boosters as rewards.

## Goal and Scope

Achievements give a player goals that last longer than a day. Each one has a bronze, a silver and a gold tier, counts by itself while the
player plays, and pays its reward without a click.

**In scope**: the rules by which achievements count, their tiers, periods and rewards, the checks of a definition, the list for players and
guests, and the first set of achievements.

**Out of scope**, with the feature that owns it:

| Topic | Feature |
|---|---|
| Editing, translating and publishing definitions, and who may do so | content-management |
| XP for a tier, levels | progression |
| Granting stitches and boosters, and how a booster works | daily-rewards |
| Place of the achievements on the page of a game and on a profile | game-catalog, player-profile |
| Handing progress to a game in its frame | game-integration |
| Results of sessions and tournaments, limits of a season | game-sessions, tournaments, seasons |

**Actors**: a player, a guest, an administrator who publishes definitions, and the platform itself, which reports sessions, levels and tournaments.

## Clarifications

### Session 2026-12-27

- Q: Which conditions can an achievement have? → A: Seven metrics in a closed list, so that every condition can be tested and explained (decided by the design, delegated by the owner)
- Q: Does play from before the publication of an achievement count? → A: No. It counts from its acceptance, and the list shows this date (decided by the design, delegated by the owner)
- Q: Can a seasonal achievement be earned again? → A: Yes, in each season anew with all rewards. Permanent and time-limited ones pay once (decided by the design, delegated by the owner)
- Q: Can the rules of a published achievement change? → A: No. Only its texts, picture and order can, and it can be withdrawn. Other rules need a new achievement (decided by the design, delegated by the owner)
- Q: How do administrators get the first set into the content management? → A: It has fixed identifiers and is accepted by the platform itself. The content management can take it over under the same identifiers (decided by the design, delegated by the owner)
- Q: Must a player claim a reward? → A: No. It is granted together with the tier (decided by the design, delegated by the owner)
- Q: How is the income from achievements limited, when administrators can add any number? → A: By fixed rewards and by limits for the number of achievements (decided by the design, delegated by the owner)
- Q: Does a session count that the player left early? → A: Yes. It was paid and settled like any other (decided by the design, delegated by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Unlock a tier by playing (Priority: P1)

A player plays as usual. When a condition is met, the tier is unlocked and its reward is there.

**Why this priority**: Without it there are no achievements.

**Independent Test**: With one published achievement for 10, 20 and 30 sessions, settle 10 paid sessions and compare the tier and the reward.

**Acceptance Scenarios**:

1. **Given** an achievement with the thresholds 10, 100 and 500 sessions and a player with 9, **When** the next paid session is settled, **Then** bronze is unlocked, and 100 stitches and the XP of bronze are granted once.
2. **Given** an achievement for a performance of 500, 750 and 950 and a player without a tier, **When** a session is settled with 800, **Then** bronze and silver are unlocked together, and both rewards are granted.
3. **Given** an unlocked bronze tier, **When** the report of the same session arrives a second time, **Then** progress, tiers and balances are unchanged.
4. **Given** a player with 9 of 10 sessions, **When** the next session is refunded after a technical failure, **Then** the progress stays at 9.

---

### User Story 2 - See goals and progress (Priority: P1)

A player opens the list of achievements and sees what is missing for the next tier, what it pays, and until when it can be earned.

**Why this priority**: A goal that nobody sees motivates nobody.

**Independent Test**: Open the list as a player with known progress and as a guest.

**Acceptance Scenarios**:

1. **Given** a player with 37 of 100 sessions and bronze, **When** they open the list, **Then** it shows bronze with its date, "37 of 100" for silver, and the reward of silver.
2. **Given** a guest, **When** they open the list, **Then** they see all conditions and rewards, no progress, and a way to sign in.
3. **Given** a player who just finished a session that unlocked a tier, **When** the result is shown, **Then** the tier is named there within 10 seconds, without loading the page again.

---

### User Story 3 - Earn seasonal and time-limited achievements (Priority: P2)

A player earns achievements that start again each month, and some that exist only for a few days.

**Why this priority**: They bring players back, but the permanent ones work without them.

**Independent Test**: Move the clock over the end of a season and of a window, and settle one session on each side.

**Acceptance Scenarios**:

1. **Given** gold in a seasonal achievement in January, **When** February starts, **Then** its progress is 0, all tiers can be earned again, and gold of January stays in the list.
2. **Given** a session that was charged on 31 January at 23:58, **When** it is settled on 1 February at 00:05, **Then** it counts for January and not for February.
3. **Given** a window that ended without a tier, **When** the player opens the list on the next day, **Then** the achievement is marked as ended and shows no reward to earn.

---

### User Story 4 - Publish an achievement safely (Priority: P2)

An administrator publishes a new achievement. A definition that cannot work or would change promises is refused with a reason.

**Why this priority**: The first set covers the start. New ones keep the platform alive.

**Independent Test**: Send valid and invalid definitions and compare the answers and the list for players.

**Acceptance Scenarios**:

1. **Given** a valid definition, **When** it is published, **Then** players see it, and it counts from this moment.
2. **Given** a definition with the thresholds 10, 10 and 20, **When** it is published, **Then** it is refused, and the answer names the thresholds.
3. **Given** a published achievement, **When** an administrator corrects its description, **Then** the new text appears, and all progress stays.
4. **Given** a published achievement, **When** an administrator lowers a threshold, **Then** the change is refused, and the old rules stay.

### Edge Cases

- One session reaches all three tiers at once: all three are unlocked and paid (FR-006, FR-007).
- The value is exactly the threshold: the tier is unlocked. One less: it is not (FR-001).
- The same session is reported twice, or two sessions are reported in reverse order: the result is the same as with one report each in order (FR-009).
- Two sessions, or a session and a tournament, are reported at the same moment: nothing is lost, and a tier is unlocked once (FR-006, FR-009).
- The reward cannot be granted at the moment: neither progress nor tier is recorded, and the report is processed again later (FR-009).
- The XP of a tier leads to a level, and this level unlocks another tier: both are granted, and the chain ends because each tier is unlocked once (FR-006).
- Several levels are reached at once: the highest one counts (FR-002).
- A session is charged before the end of a season and settled after it: it counts for the season of the charge, also when its achievement is shown as ended already (FR-005, FR-015).
- A tournament ends exactly at the end of a season or window: it counts for the period that ends there (FR-005).
- A session was charged before an achievement was accepted and is settled after it: it does not count for this achievement (FR-005, FR-008).
- An achievement is published in the middle of a season: it counts from then on, and completely from the next season (FR-008).
- An achievement is withdrawn while a session is open: the session counts for it only if it was settled before (FR-013).
- A seasonal achievement is withdrawn to make room for another one: its place is free in the next season (FR-011).
- The game of an achievement is no longer offered: the achievement is not shown as open, and unlocked tiers stay visible (FR-014, FR-015).
- A player plays on two sides of midnight in UTC: each session counts for the active day of its charge (FR-002, FR-005).
- A tournament is cancelled: it counts for nobody (FR-003).
- A player is blocked while a session is open: the session counts as usual when it is settled (FR-003).
- A tournament ends while the account of a participant is deleted, or an account is deleted before a report is processed: the report has no effect and does not hold up others (FR-018).
- A player without any session opens the list: every achievement is there with a progress of 0 (FR-014).
- No achievement is published: the list says that there is none at the moment (FR-014).
- The report of a session is processed more than 10 seconds after the settlement: the result page says nothing about achievements, and the list shows the tier as soon as it is processed (FR-016).
- The same definition is sent again: the answer is the same, and counting does not start again (FR-008, FR-012).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Three tiers

`req:achievements/fr-001#1`

Every achievement MUST have the tiers bronze, silver and gold, each with a whole number as its threshold. A tier MUST be reached as soon as the value of the achievement is equal to its threshold or above it.

Needs: impl, test

#### FR-002: Metrics

`req:achievements/fr-002#1`

Every achievement MUST measure exactly one of these values within its period. "Session" means a settled paid session.

| Metric | Value | Optional limit |
|---|---|---|
| `settled_sessions` | Number of sessions | One game |
| `best_performance` | Highest performance of one session | One game |
| `distinct_games` | Number of different games with at least one session | Only sessions with a minimum performance |
| `active_days` | Number of days in UTC on which at least one session was charged | none |
| `tournaments_entered` | Number of finalized tournaments in which the player has a place | none |
| `tournaments_won` | Number of finalized tournaments in which the player has the first place | none |
| `level_reached` | Highest level reached | none |

Needs: impl, test, req:progression/fr-017#*, req:tournaments/fr-015#*

#### FR-003: What never counts

`req:achievements/fr-003#1`

Demo sessions, refunded sessions, sessions that are not settled yet, and cancelled tournaments MUST NOT change any achievement. A settled session MUST count whatever its stake and however it ended.

Needs: impl, test, req:game-sessions/fr-019#*

#### FR-004: Periods

`req:achievements/fr-004#1`

Every achievement MUST have one of three periods: permanent, season, or a window with a start and an end. A seasonal achievement MUST start with a value of 0 and without a tier in every season. A window MUST start and end at 00:00 UTC and last 1 to 31 days.

Needs: impl, test

#### FR-005: The cause decides the period

`req:achievements/fr-005#1`

A session MUST count for the period that contains the instant of its charge, a tournament for the period that contains the last moment before its end, and a level for the period that contains the instant of the cause of its XP. The time of processing MUST NOT matter.

Needs: impl, test, req:seasons/fr-002#*, test:achievements/fr-005-season, test:achievements/fr-005-tournament

#### FR-006: Each tier once

`req:achievements/fr-006#1`

A tier MUST be unlocked at most once for each player, achievement and period, and MUST never be taken away. If one cause reaches several tiers, all of them MUST be unlocked together.

Needs: impl, test, test:achievements/fr-006-several, test:achievements/fr-006-concurrent, test:achievements/fr-006-chain

#### FR-007: Reward of a tier

`req:achievements/fr-007#1`

Unlocking a tier MUST grant, without an action of the player, 100 stitches for bronze, 300 stitches for silver, and 1000 stitches with one loyalty booster for gold, and the XP that progression defines for this tier. A reward MUST NOT contain beads or items.

Needs: impl, test, req:daily-rewards/fr-012#*, req:progression/fr-004#*

#### FR-008: Start of counting

`req:achievements/fr-008#1`

An achievement MUST only count causes from the instant at which its first version was accepted. A later version MUST NOT change this instant or any progress.

Needs: impl, test, test:achievements/fr-008-before

#### FR-009: Complete and repeatable processing

`req:achievements/fr-009#1`

The progress, the unlocked tiers and the rewards of one cause MUST be recorded together or not at all. Repeated causes, and causes in any order, MUST lead to the same progress, tiers and rewards. The date of a tier MUST be the instant of the cause with which its threshold was reached.

Needs: impl, test, test:achievements/fr-009-repeat, test:achievements/fr-009-rollback

#### FR-010: Checks of a definition

`req:achievements/fr-010#1`

A definition MUST be refused, with every reason named, if one of these conditions is not met:

- The thresholds are whole numbers with `1 ≤ bronze < silver < gold`, and none is above 100 000.
- For `best_performance`, a minimum performance and `level_reached`, no number is above 1000, 1000 and 60.
- For `distinct_games`, gold is not above the number of games offered at this moment.
- For `active_days`, gold is not above 28 for a season, and not above the number of days of a window.
- A game that is named exists in the catalog, and the metric allows a limit to one game.
- The first version of a window is accepted before the window starts.
- A title and a description exist in English.

Needs: impl, test

#### FR-011: Limits for the number of achievements

`req:achievements/fr-011#1`

At most 30 permanent achievements MUST be published at the same time. For each season, at most 6 seasonal and time-limited achievements together MUST be published whose period lies at least partly in this season. An achievement that is withdrawn during its period MUST still take its place in this limit until the season ends. A definition that exceeds a limit MUST be refused with this reason.

Needs: impl, test, test:achievements/fr-011-withdrawn

#### FR-012: Fixed rules

`req:achievements/fr-012#1`

After the first acceptance, a new version of an achievement MUST only be able to change its titles, descriptions, picture, order and whether it is withdrawn. A version that changes the metric, a limit of the metric, a threshold or the period MUST be refused, and the accepted version MUST stay in force.

Needs: impl, test, req:content-management/fr-010#*

#### FR-013: Withdrawal

`req:achievements/fr-013#1`

A withdrawn achievement MUST stop counting at the acceptance of its withdrawal and MUST disappear for players without a tier in it. Unlocked tiers and rewards MUST stay. A withdrawn achievement MUST NOT be published again.

Needs: impl, test, test:achievements/fr-013-open

#### FR-014: List for a player

`req:achievements/fr-014#1`

A player MUST see for each open achievement its title and description, the three thresholds with their rewards, the own value, the unlocked tiers with their dates, the instant from which it counts, and the end of a season or window. It MUST be possible to narrow the list to one game. An achievement for a game that is not offered MUST NOT be shown as open.

Needs: impl, test, test:achievements/fr-014-empty, test:achievements/fr-014-hidden, test:achievements/fr-014-keyboard, test:achievements/fr-014-loading, test:achievements/fr-014-page, test:achievements/fr-014-phone

#### FR-015: Ended achievements

`req:achievements/fr-015#1`

A season or window in which the player unlocked a tier MUST stay in the list of this player without a time limit, marked as ended, with its season or dates. A window without a tier MUST be shown as ended for 30 days and then no longer. A season without a tier MUST NOT be shown after its end.

Needs: impl, test

#### FR-016: News after a session

`req:achievements/fr-016#1`

While all parts of the platform work, a tier MUST be unlocked within 5 seconds of the settlement that caused it. Within 10 seconds of the settlement, the platform MUST name the tier and its reward with the result of this session, without loading the page again, and MUST announce it once to assistive technology.

Needs: impl, test, test:achievements/fr-016-late

#### FR-017: List for a guest

`req:achievements/fr-017#1`

A guest MUST see the open achievements with their conditions, rewards and ends, without any progress, and with a way to register or sign in.

Needs: impl, test

#### FR-018: Deletion and export of an account

`req:achievements/fr-018#1`

The export of an account MUST contain the progress and the unlocked tiers of the player. The deletion of an account MUST remove both, and a cause that is processed later MUST have no effect for this account.

Needs: impl, test, req:player-identity/fr-016#*, req:player-identity/fr-017#*, test:achievements/fr-018-late

#### FR-019: Highest tier for the profile

`req:achievements/fr-019#1`

For each achievement in which a player has a tier, the platform MUST be able to name the highest tier of all periods for the public profile. Progress, dates and tiers that are not unlocked MUST NOT be part of it.

Needs: impl, test

#### FR-020: First set

`req:achievements/fr-020#1`

The platform MUST start with these ten achievements, which pass all checks of a definition and together use every metric and every period:

| Title | Metric and limit | Period | Bronze | Silver | Gold |
|---|---|---|---|---|---|
| Warming Up | `settled_sessions` | permanent | 10 | 100 | 500 |
| Steady Hands | `best_performance` | permanent | 500 | 750 | 950 |
| Well Travelled | `distinct_games` | permanent | 1 | 2 | 3 |
| Champion | `tournaments_won` | permanent | 1 | 3 | 10 |
| Deep Delver | `settled_sessions` in Dungeon Run | permanent | 5 | 50 | 200 |
| All-Rounder | `distinct_games` with a performance of at least 600 | season | 1 | 2 | 3 |
| Regular | `active_days` | season | 5 | 12 | 20 |
| Climber | `level_reached` | season | 5 | 15 | 30 |
| Contender | `tournaments_entered` | season | 1 | 3 | 8 |
| Opening Week | `best_performance` in Meteor Rush | window, the first 7 full days after its acceptance | 400 | 650 | 900 |

An achievement of this set that cannot be accepted yet, because a game is missing, MUST be added with the first start of the platform at which it can be.

Needs: impl, test

### Key Entities

- **Achievement**: a definition with a title, a description, a metric with its limit, a period, three thresholds, a picture, an order, the instant of its first acceptance, and whether it is withdrawn.
- **Period**: the time in which an achievement counts. A permanent one has one period without an end, a seasonal one has one for each season, a window has exactly one.
- **Progress**: the value of one player in one achievement and period. It never falls.
- **Unlocked tier**: the fact that a player reached a tier in a period, with its instant and its cause. It never disappears while the account exists.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Same result in every order

`req:achievements/sc-001#1`

For at least 1000 generated series of sessions, levels and tournaments, processed in random order and with random repetitions, progress, tiers and granted rewards are the same as after processing each cause once in the order of its instant.

Needs: test

#### SC-002: Bounded income

`req:achievements/sc-002#1`

With the largest allowed number of seasonal and time-limited achievements and gold in all of them, a player receives exactly 8400 stitches and 6 loyalty boosters from the achievements of one season.

Needs: test

### Outcomes Checked by Hand

- **Clear goals**: five people who see the list for the first time can say for three achievements what they still have to do and until when.

## Assumptions

- Accounts, paid sessions, seasons, progression, tournaments and the granting of rewards exist as their features define them. Permanent achievements about sessions work
  without tournaments.
- The report about a finalized tournament names the players with a place, and the report about a level names the level and the instant of its cause.
- A season is only finalized after all reports with a cause in it were processed, as the seasons feature defines. XP of a tier therefore never arrives for a finalized season.
- Thresholds are hypotheses. The scores that median players reach, and the income from achievements with the upper limit named here, are
  checked by the simulations of the quality feature.
- An achievement that a player cannot reach any more, because its season is nearly over, is still shown. Its end is visible.
- Secret achievements, achievements with one tier only, and a comparison with other players are not planned.

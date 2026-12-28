# Feature Specification: XP and levels of a season with their rewards

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Implemented. Review by a person is open

**Input**: The brief of the owner: players get XP for sessions in proportion to their spend, for tournaments, achievements, quests and
activity, and the levels of a season grant items, currency and bonuses.

## Goal and Scope

Everything a player does in a season adds up to one number, the XP, and the XP leads to levels with rewards. The player sees at any time
where they stand, why, and what comes next.

| In scope | Out of scope, and who owns it |
|---|---|
| How much XP each source is worth, and that it counts once | When a quest, an achievement or a tournament is completed: daily quests, achievements, tournaments |
| Levels 1 to 60 and the XP they need | Start and end of a season, its closing, and the multiplier that follows from a level: seasons |
| The reward of each level, and the track with its items | How beads, boosters and items are granted, and the compensation for an owned item: daily rewards, shop |
| The page with the progress of the player | Rankings by XP: leaderboards. Level on the public profile: player profile |

**Actors**: the player, the administrator who prepares the items of a season, and the features of the platform that report a source of XP.

## Clarifications

### Session 2026-12-27

- Q: Does the first level have a reward? → A: No. Every season starts at level 1, so rewards begin with level 2. A season has 59 rewards, 12 of them with an item and a booster (decided by the design, delegated by the owner)
- Q: Does a place in a tournament replace the XP for taking part? → A: No, both are added. The first one gets 100 + 1000 (decided by the design, delegated by the owner)
- Q: What happens after level 60? → A: The XP keeps growing, for the ranking. There is no further level and no further reward (decided by the design, delegated by the owner)
- Q: Does a booster count for quests, achievements, tournaments or the active day? → A: No, only for the XP of sessions (decided by the design, delegated by the owner)
- Q: May a level grant an item that is also sold in the shop? → A: Yes. Who bought it before gets the compensation of the shop. Only items of the starter set are refused, because everybody owns them (decided by the design, delegated by the owner)
- Q: Is the XP of a tournament awarded together with its finalization? → A: No, right after it and once for each participant. The season is not closed before all of it is awarded (decided by the design, delegated by the owner)
- Q: May an administrator change the items of a season that has started? → A: No. Every player of a season has the same track (decided by the design, delegated by the owner)
- Q: Does a blocked account still get XP? → A: Yes, for what it did before. A session that was open at the time of the block is settled normally (decided by the design, delegated by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Gain XP by playing (Priority: P1)

A player finishes a paid session and gets XP for what they spent on it, and once a day for being there.

**Why this priority**: Without XP there is no level, no ranking and no multiplier.

**Independent Test**: Settle sessions with known stakes and compare the XP of the season with a calculation by hand.

**Acceptance Scenarios**:

1. **Given** a new season and a player without a booster, **When** a session with a stake of 50 and one applied continue of 25 is settled as the first of the day, **Then** the player has 75 + 50 = 125 XP.
2. **Given** an XP booster at the charge of a session with a spend of 75, **When** the booster ends before the settlement, **Then** the session still gives 112 XP.
3. **Given** a settled session, **When** its settlement is repeated, **Then** the XP is unchanged.
4. **Given** a session that is refunded, **When** the refund is complete, **Then** the player has no XP from it.

---

### User Story 2 - Reach levels and get their rewards (Priority: P1)

A player crosses the threshold of a level and has its reward at once, without claiming it.

**Why this priority**: The rewards are the reason to progress.

**Independent Test**: Award XP across one and across several thresholds and compare level, beads, items and boosters.

**Acceptance Scenarios**:

1. **Given** a player with 199 XP, **When** they get 1 XP, **Then** they are at level 2 and have 50 more beads.
2. **Given** a player at level 1 with 0 XP, **When** they get 1100 XP in one award, **Then** they are at level 5, have 200 more beads, the item of level 5 and an XP booster.
3. **Given** a player who owns the item of level 5, **When** they reach level 5, **Then** they get the compensation instead of the item.
4. **Given** a player who reached level 5 in the last season, **When** they reach it in this one, **Then** they get its reward again.

---

### User Story 3 - See the progress (Priority: P1)

A player opens the page of their progress and sees level, XP, the way to the next level, all rewards, and where the XP came from.

**Why this priority**: Progress that cannot be seen motivates nobody.

**Independent Test**: Prepare a player with XP from every source and compare the page with the data, with a keyboard and on a phone.

**Acceptance Scenarios**:

1. **Given** a player with 1250 XP, **When** they open the page, **Then** they see level 5, 150 of 400 XP to level 6, and the reward of level 6.
2. **Given** a player without XP in this season, **When** they open the page, **Then** they see level 1, 0 of 200 XP and what gives XP.
3. **Given** a session that led to a new level, **When** its result is shown, **Then** it names the XP, a booster that applied, the level and the reward.

---

### User Story 4 - Prepare the items of a season (Priority: P2)

An administrator chooses which items the levels of a coming season grant.

**Why this priority**: The default track works without it, but every season would be the same.

**Independent Test**: Publish a valid and several invalid tracks and reach level 5 in a season that uses the valid one.

**Acceptance Scenarios**:

1. **Given** 12 different accepted items, **When** the administrator publishes them as a track for the next season, **Then** the track is accepted.
2. **Given** a track with 11 items, an unknown item or an amount of beads, **When** it is published, **Then** it is refused with the reason.
3. **Given** a season that has started, **When** its track is changed, **Then** the change is refused.

---

### Edge Cases

- XP lands exactly on a threshold: the level is reached (FR-008).
- One award crosses several levels: every reward in between is granted once (FR-011).
- Two sources award XP to the same player at the same moment: both count, and the level between them is rewarded once (FR-012).
- The same source is reported twice, also after a restart: the second report changes nothing (FR-006).
- The same source is reported again with another amount: it is refused, and the first award stays (FR-006).
- A session is charged at 23:59:59 on the last day of a month and settled after midnight: its XP and its active day belong to the old season (FR-007, FR-002).
- A tournament ends at 00:00 on the first of a month: its XP belongs to the season before (FR-007).
- A player reaches a level of the old season in the first minutes of the new one: the reward is that of the old season, and the new season still starts at level 1 (FR-007, FR-009).
- XP arrives for a season that is already final: it is refused, nothing else of the operation is kept, and operators are alarmed (FR-014).
- A player is at level 60 and gets more XP: the XP grows, the level and the rewards do not (FR-008).
- Two sessions of the same day are settled: only the first one gives the XP of the active day (FR-002).
- The first session of a day is refunded and the second one settled: the second one gives the XP of the active day (FR-002).
- Awarding the XP of a tournament is interrupted after a part of the participants: the rest get theirs, and nobody gets it twice (FR-005, FR-006).
- The booster granted by a level overlaps a session that was charged before: that session is not boosted (FR-001).
- Granting the reward fails: neither the XP nor the level nor the reward is kept, and repeating the operation completes all three (FR-013).
- A season has no track of its own: the default one applies (FR-016).
- An item of the track was withdrawn from sale: the level still grants it (FR-010).
- The account was deleted before the XP of an achievement arrives: nothing is awarded, and the operation counts as done (FR-018).
- The progress cannot be read: the page keeps its frame, says so and offers to try again (FR-019).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: XP of a session

`req:progression/fr-001#1`

The settlement of a paid session MUST award `floor(spend × booster / 1000)` XP, where the booster is the permille of the XP booster in effect at the instant of the charge, and 1000 without one. A refunded session and a demo session MUST NOT give XP.

Needs: impl, test, test:progression/fr-001-open, req:game-sessions/fr-015#*, req:daily-rewards/fr-015#*

#### FR-002: XP of an active day

`req:progression/fr-002#1`

The first settled session of a player among those charged on the same day in UTC MUST award 50 XP in addition. Every further one of that day MUST NOT.

Needs: impl, test, test:progression/fr-002-refund

#### FR-003: XP of a quest

`req:progression/fr-003#1`

Each completed daily quest MUST award 50 XP, whatever its difficulty.

Needs: impl, test

#### FR-004: XP of an achievement

`req:progression/fr-004#1`

Each unlocked tier of an achievement MUST award XP: 100 for bronze, 250 for silver and 500 for gold. Several tiers that are unlocked together MUST each award theirs.

Needs: impl, test

#### FR-005: XP of a tournament

`req:progression/fr-005#1`

A finalized tournament MUST award 100 XP to each participant with a place, and in addition 1000 to the first, 600 to the second and 400 to the third. A cancelled tournament MUST NOT award XP.

Needs: impl, test, test:progression/fr-005-interrupted, req:tournaments/fr-015#*

#### FR-006: Once for each source

`req:progression/fr-006#1`

Each source of XP MUST count at most once for a player: a session, a day, a quest, a tier of an achievement, and the participation and the place in a tournament. A repeated award MUST return the first result without a change. A repeated award with another amount or another instant MUST be refused.

Needs: impl, test, test:progression/fr-006-conflict

#### FR-007: Season of the cause

`req:progression/fr-007#1`

XP and the levels it leads to MUST belong to the season in which their cause happened, and never to that of the processing. For a session and its active day the cause is the charge, for a tournament the last instant before its end, for a quest and an achievement the instant that the feature reports.

Needs: impl, test, test:progression/fr-007-tournament, req:seasons/fr-002#*

#### FR-008: Levels

`req:progression/fr-008#1`

The level MUST follow from the XP of the season alone: it is the highest `n` from 1 to 60 for which the XP is at least `200 × (n − 1) + 25 × (n − 1) × (n − 2)`. XP above level 60 MUST still be counted, without a further level.

Needs: impl, test, test:progression/fr-008-top

#### FR-009: Beads for each level

`req:progression/fr-009#1`

Each level from 2 to 60 MUST grant 50 beads when it is reached, without an action of the player.

Needs: impl, test, req:daily-rewards/fr-012#*

#### FR-010: Item and booster for each fifth level

`req:progression/fr-010#1`

The levels 5, 10, 15 and so on up to 60 MUST in addition grant one XP booster and the item that the track of the season names for the level. An item of the track that is no longer sold MUST still be granted.

Needs: impl, test, req:daily-rewards/fr-012#*, req:shop/fr-009#*

#### FR-011: Each reward once in a season

`req:progression/fr-011#1`

The reward of each level MUST be granted exactly once for each player and season. An award that reaches several levels MUST grant the reward of each of them. A level that is reached again in another season MUST grant its reward again.

Needs: impl, test, test:progression/fr-011-several

#### FR-012: Simultaneous awards

`req:progression/fr-012#1`

Awards for the same player that arrive at the same time MUST all be counted. XP, level and rewards MUST be the same as if they had arrived one after the other, in any order.

Needs: impl, test

#### FR-013: Together with the cause

`req:progression/fr-013#1`

The XP, the levels and their rewards MUST be stored together with the operation that awards them, or not at all. After an interruption at any point, repeating the operation MUST lead to the same state as without the interruption.

Needs: impl, test

#### FR-014: Finished season

`req:progression/fr-014#1`

An award for a season whose results are final MUST be refused without a change, and MUST be visible to operators as an error that needs a person.

Needs: impl, test, req:seasons/fr-009#*

#### FR-015: Track of a season

`req:progression/fr-015#1`

An administrator MUST be able to publish a track that names exactly one item for each of the levels 5, 10, 15 and so on up to 60. The track MUST be refused with a reason if an item is missing, is named twice, is unknown or belongs to the starter set that everybody owns, or if the track contains amounts of beads or XP.

Needs: impl, test

#### FR-016: Default and fixed track

`req:progression/fr-016#1`

A season without a track of its own MUST use the default track, which always exists. From the start of a season its track MUST NOT change, and a change of a track that a started season uses MUST be refused.

Needs: impl, test, test:progression/fr-016-started, req:seasons/fr-015#*

#### FR-017: Report of awards and levels

`req:progression/fr-017#1`

Each award MUST be reported to the other features of the platform once it is stored, with the source, the XP gained and the new XP of the season. Each reached level MUST be reported on its own. A repeated award MUST NOT lead to another report.

Needs: impl, test

#### FR-018: Export and deletion

`req:progression/fr-018#1`

The export of an account MUST contain its XP, level and awards for each season. Deleting the account MUST remove them. An award for a deleted account MUST change nothing and MUST count as done.

Needs: impl, test, test:progression/fr-018-late, req:player-identity/fr-016#*, req:player-identity/fr-017#*

#### FR-019: Page of the progress

`req:progression/fr-019#1`

A player MUST see their own season with its end, their level, their XP, the XP that is missing for the next level, the reward of each level with a mark for those they have, and the sum of XP for each kind of source. A player without XP MUST see level 1 and what gives XP. At level 60 the page MUST say that all levels are reached. A guest MUST be asked to sign in and MUST NOT see anybody's progress.

Needs: impl, test, test:progression/fr-019-empty, test:progression/fr-019-guest, test:progression/fr-019-keyboard, test:progression/fr-019-unavailable

#### FR-020: XP in the result of a session

`req:progression/fr-020#1`

The result of a settled session MUST show the XP of the session, whether a booster applied, the XP of the active day if it was the first one, and each level that was reached with its reward. The information MUST be readable as text, also for assistive technology and with reduced motion.

Needs: impl, test, req:game-sessions/fr-020#*

### Key Entities

- **Season progress**: The XP of one player in one season, and the instant at which the present XP was reached. The level follows from the XP. It starts with the first award.
- **XP award**: One source that counted for one player, with the amount before and after the booster, the instant of its cause and its season. It never changes.
- **Level reward**: The record that a player got the reward of one level in one season.
- **Level track**: The 12 items for every fifth level. One default track exists, and administrators make others for seasons.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Reference month

`req:progression/sc-001#1`

A player with 30 days of 200 XP from sessions, 50 from the active day and 150 from quests has 12 000 XP, is at level 19, and has received exactly 900 beads, 3 items and 3 XP boosters from levels.

Needs: test

#### SC-002: Same result in any order

`req:progression/sc-002#2`

For every generated sequence of awards with repetitions, in any order and partly at the same time, at least 200 in an automatic run and 5000 in the complete run of [028 platform-quality](../028-platform-quality/spec.md#fr-001-layers-and-their-moments), the XP is the sum of the distinct awards, and every reached level has exactly one reward.

Needs: test

### Outcomes Checked by Hand

- **Understanding**: a new player can say after one minute on the page what gives XP and what the next level brings.
- **Balance**: whether level 19 for an average month is right is a hypothesis. The simulations of the platform quality check it.

## Assumptions

- All numbers follow the economy model of the platform. They are hypotheses until simulations ran.
- The spend contains only the stake and the continues that were applied. Game sessions decides which ones these are.
- Boosters start when they are granted and do not change sessions that were charged before. Daily rewards owns this rule.
- Seasons finalizes a season only after all its causes are processed, so an award for a finished season points to a defect.
- The shop provides 12 items for the default track that exist from the first day. An accepted item is never deleted, only withdrawn from sale.
- An item that a player owns already becomes stitches. The shop owns the amount.
- The definition of a season names its track. Seasons owns that definition.
- Rewards of levels may contain beads. Those of quests, achievements and the calendar may not, as the owner decided.
- The XP of earlier seasons stays stored. Their final level and place are shown from the results of seasons.

# Feature Specification: Seasons

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: In implementation

**Not implemented yet**: FR-003, FR-004, FR-005, FR-006, FR-007, FR-008, FR-009, FR-010, FR-012, FR-013, FR-014, FR-015, FR-016, FR-017, FR-018, FR-019, FR-020, FR-021, SC-001, SC-002, SC-003

**Input**: The brief of the owner: a season is a calendar month, after which level, XP and ranking start again while everything else stays,
and the level reached decides the loyalty multiplier of the next season.

## Goal and Scope

Every month gives all players a common new start and rewards what they reached in the last one. This feature defines when a season starts and
ends, closes it exactly once with a lasting result for each player, and derives the loyalty multiplier of the next season.

**In scope**

- The calendar of the seasons, and to which season something belongs
- Closing: when it may happen, the result of each player, repetition after an interruption
- The loyalty multiplier of a player for a season
- Name, description, theme and level track of a season
- A page about the running season, and the past seasons of a player

**Out of scope**

| Subject | Feature that owns it |
|---|---|
| XP, levels, level rewards, content of a level track | 011-progression |
| Order and display of the season ranking, rankings of games | 016-leaderboards |
| Use of the multiplier, correction of provisional grants | 009-loyalty |
| End of sessions, limits for their duration | 007-game-sessions |
| Finalization of tournaments | 021-tournaments |
| Expiry of seasonal and time-limited achievements | 012-achievements |
| Expiry of daily quests | 013-daily-quests |
| Editing and permissions of administrators | 023-content-management |
| Colours of the themes and their contrast | 025-app-shell |

**Actors**: the player, whose season starts and ends. The guest, who can read about the running season. The administrator, who gives a season
its name, theme and level track. The operator, who is alarmed when a closing is blocked.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Start a new season with everybody (Priority: P1)

At the start of a month in UTC every player begins again at level 1, and keeps everything that they own.

**Why this priority**: It is the purpose of seasons, and XP and rankings cannot exist without their boundaries.

**Independent Test**: Set the clock to both sides of a boundary and compare all data of a player.

**Acceptance Scenarios**:

1. **Given** a player at level 18 on 31 January 2027, **When** the clock reaches 1 February 00:00 UTC, **Then** they are at level 1 with 0 XP in the season 2027-02.
2. **Given** the same player, **When** the season changes, **Then** beads, stitches, items, equipped cosmetics, permanent achievements, saved games, statistics and running boosters are unchanged.
3. **Given** the closing of January has not finished, **When** a player starts a session in February, **Then** it works and counts for February.

---

### User Story 2 - Get the result that was earned (Priority: P1)

Everything that began before the end of the month counts for that month, and the result of each player is then fixed.

**Why this priority**: A lost last session or a changing result would destroy the trust in the ranking.

**Independent Test**: End a month with an open session, an unfinished tournament and an unprocessed consequence, and complete them one by one.

**Acceptance Scenarios**:

1. **Given** a session charged at 23:59:59 on 31 January, **When** it is settled at 00:14 on 1 February, **Then** its XP counts for January, and January is finalized afterwards.
2. **Given** a tournament that ends on 1 February at 00:00, **When** it is not finalized yet, **Then** January is not finalized either.
3. **Given** nothing of January is open, **When** the season is closed, **Then** each player with XP has a result with level, XP and place.
4. **Given** a closing that was interrupted halfway, **When** it runs again, **Then** the results are the same as without the interruption.

---

### User Story 3 - Benefit from the level reached (Priority: P1)

A player with a high level in one season gets more stitches during the whole next one.

**Why this priority**: It connects the seasons, so that the end of a month is worth playing for.

**Independent Test**: Finalize a season with known levels and ask for the multipliers.

**Acceptance Scenarios**:

1. **Given** level 21 at the end of January, **When** January is finalized, **Then** the multiplier for February is 1200 permille.
2. **Given** level 60, **When** the season is finalized, **Then** the multiplier is 1500 permille.
3. **Given** a player who registered in February, **When** January is finalized, **Then** their multiplier for February is 1000 permille and final.
4. **Given** January is not finalized, **When** the multiplier of a player from January is needed, **Then** it is 1000 permille and not final.

---

### User Story 4 - Know what the season is about (Priority: P2)

A visitor sees the name and the end of the running season, what will start again, and what stays. A player also sees their past seasons.

**Why this priority**: Nobody should be surprised by a level that is gone.

**Independent Test**: Open the page as a guest and as a player with two past seasons.

**Acceptance Scenarios**:

1. **Given** a running season, **When** a guest opens the page, **Then** they see its name, its end in their own time zone, and the two lists of what starts again and what stays.
2. **Given** two finalized seasons, **When** the player opens the page, **Then** both are listed with level, XP, place and the multiplier that followed.
3. **Given** the last season is still being closed, **When** the player opens the page, **Then** it says that the results are being counted.

---

### User Story 5 - Give a season its character (Priority: P3)

An administrator prepares the name, the description, the theme and the level track of a coming season.

**Why this priority**: It makes seasons different from each other, but they work without it.

**Independent Test**: Publish a definition for the next season, and leave out the one after it.

**Acceptance Scenarios**:

1. **Given** a definition for 2027-02, **When** February starts, **Then** its name and theme are shown.
2. **Given** no definition for 2027-03, **When** March starts, **Then** it is called "March 2027" and has the default theme and the default level track.
3. **Given** February has started, **When** an administrator changes its level track, **Then** the change is refused with a reason.

---

### Edge Cases

- A leap year or a month with 28, 30 or 31 days: the season has the length of the month (FR-001).
- Summer time starts or ends in the time zone of a player: the season does not change, only its display (FR-001, FR-018).
- A session is charged in the last millisecond of a month: it belongs to this month (FR-002).
- Something happens exactly at 00:00:00.000 on the first: it belongs to the new season (FR-002).
- A tournament ends exactly at 00:00:00.000 on the first: it belongs to the season before (FR-002).
- The charge of a session is recorded only moments after midnight, with an instant before it: the closing takes it into account (FR-005).
- An achievement for January is only noticed on 1 February: its XP counts for January, and the closing waits for it (FR-005).
- A session charged before midnight stays open: it ends at the limit of 007-game-sessions, and the closing goes on without help (FR-005).
- A consequence cannot be processed: the closing waits, and an alarm is raised after 1 hour (FR-005, FR-014).
- The backend is stopped over the turn of the month: the new season is in force at its start, and the closing is made up for (FR-003, FR-006).
- The backend is stopped for more than a whole month: the seasons are closed one after the other, oldest first (FR-006).
- Two closings of the same season run at the same time: there is one result and one announcement (FR-009).
- Two players have the same XP: their order is that of the season ranking, and no place is given twice (FR-007).
- A player never got XP in a season: they have no result, and their next multiplier is 1000 permille (FR-007, FR-012).
- A player is blocked when the season is closed: they have a result without a place, and the next player moves up (FR-008).
- A player is blocked after the closing: the places stay as they are (FR-010).
- An account is deleted after the closing: its result is removed, and the places of the others stay (FR-010).
- An account is deleted while the season is being closed: it has no result afterwards, and either the places have no gap or the deletion came after the finalization (FR-020).
- Nobody played in a season: it is finalized without results (FR-009).
- The first season of the platform has none before it: every multiplier is 1000 permille and final from its start (FR-012).
- A player skips a season: the multiplier follows from the season directly before, not from the last one played (FR-012).
- A booster runs from 31 January to 1 February: it goes on until its end (FR-004).
- Two definitions for the same month are published: the second one is refused (FR-015).
- A guest opens the page shortly before the season ends: the page is not stored beyond the end (FR-021).
- A guest gets a page that was stored a moment ago: the time left is still right (FR-021).
- The running season cannot be read: the page says so and offers a repeat, and nobody stores or lists it (FR-021).
- The first definition of a running season arrives late: without a level track it is accepted, with one it is refused (FR-016).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Calendar month in UTC

`req:seasons/fr-001#1`

A season MUST be one calendar month in UTC. It MUST start at 00:00:00.000 on the first day, include this instant, and exclude the start of the next month. Its identifier MUST be the year and the month in the form `YYYY-MM`. Neither the time zone of a player nor an administrator may change these boundaries.

Needs: impl, test

#### FR-002: Season of a cause

`req:seasons/fr-002#1`

A consequence MUST belong to the season of its cause, however late it is processed. A session belongs to the season of its charge. Something with a planned end, such as a tournament, belongs to the season of the last millisecond before its end.

Needs: impl, test, test:seasons/fr-002-tournament

#### FR-003: Start without waiting

`req:seasons/fr-003#1`

A new season MUST be in force from its first instant, without an action of a person and whether or not the season before has been closed. Sessions, XP and rankings of the new season MUST work while the season before is being closed.

Needs: impl, test, test:seasons/fr-003-stopped

#### FR-004: What starts again

`req:seasons/fr-004#1`

At the start of a season each player MUST have level 1, 0 XP and no place in the season ranking. The change of a season MUST NOT change anything else: beads, stitches, owned items, equipped cosmetics, permanent achievements and those already unlocked, saved games, statistics, history, and boosters, which run until their own end.

Needs: impl, test, req:progression/fr-007#*

#### FR-005: Conditions of the closing

`req:seasons/fr-005#1`

A season MUST only be closed when no paid session charged in it is open, no tournament that belongs to it is without a final state, and no consequence of a cause in it is waiting to be processed. Until then its results MUST stay open for these consequences.

Needs: impl, test, test:seasons/fr-005-charge, test:seasons/fr-005-chain, req:game-sessions/fr-018#*, req:game-sessions/fr-019#*, req:tournaments/fr-012#*

#### FR-006: Closing without help

`req:seasons/fr-006#1`

The conditions of the closing MUST be checked at least once a minute from the end of a season, and the closing MUST start by itself when they are met. Seasons MUST be closed in their order, each only after the one before it. After an interruption of the platform, all seasons that have ended MUST be closed without an action of a person.

Needs: impl, test, test:seasons/fr-006-order

#### FR-007: Result of a player

`req:seasons/fr-007#1`

The closing MUST record for each player with at least 1 XP in the season the level, the XP and the place. The places MUST follow the order of the season ranking of 016-leaderboards, start at 1, and be given without gaps and without repetition.

Needs: impl, test, test:seasons/fr-007-equal, req:leaderboards/fr-001#*, req:progression/fr-008#*

#### FR-008: Blocked players

`req:seasons/fr-008#1`

A player who is blocked at the closing MUST get a result with level and XP and without a place. The players behind them MUST move up.

Needs: impl, test, req:player-identity/fr-019#*

#### FR-009: Finalized once and in one step

`req:seasons/fr-009#1`

The results of a season, the multipliers for the next one and the announcement of the finalization MUST take effect together, exactly once for each season. Before that, no result may be shown or used as final. A closing that is interrupted or runs twice MUST lead to the same results as a single one.

Needs: impl, test, test:seasons/fr-009-parallel, test:seasons/fr-009-empty

#### FR-010: Fixed results

`req:seasons/fr-010#1`

Results of a finalized season MUST NOT change afterwards, except that the deletion of an account removes its own. Every other feature MUST be able to ask whether a season is finalized, so that 011-progression can refuse late XP.

Needs: impl, test, test:seasons/fr-010-deletion

#### FR-011: Loyalty multiplier

`req:seasons/fr-011#1`

The loyalty multiplier of a player for a season MUST be `1000 + 10 × (min(level, 51) − 1)` permille, where the level is the one in the result of the season directly before. It MUST apply to the whole season and MUST stay available after the season ended.

Needs: impl, test

#### FR-012: Multiplier without a season before

`req:seasons/fr-012#1`

A player without a result in the season directly before MUST have a multiplier of 1000 permille, whatever they reached in an earlier one. In the first season of the platform, the multiplier of every player MUST be 1000 permille and final from the start.

Needs: impl, test, test:seasons/fr-012-gap

#### FR-013: Multiplier that is not final

`req:seasons/fr-013#1`

As long as the season before is not finalized, the multiplier of every player MUST be given as 1000 permille together with the statement that it is not final. With the finalization it MUST become final for all players at the same moment.

Needs: impl, test

#### FR-014: Alarm for a blocked closing

`req:seasons/fr-014#1`

If a season is not finalized 1 hour after its end, the operator MUST be alarmed, and again every hour until it is. The alarm MUST name the season, how long it has been waiting, and which condition is not met. There MUST NOT be a way to close a season although a condition is not met.

Needs: impl, test

#### FR-015: Definition of a season

`req:seasons/fr-015#1`

An administrator MUST be able to publish for a season a name of 3 to 60 characters, a description of up to 500 characters, one theme from the closed list `classic`, `spring`, `summer`, `autumn` and `winter`, and optionally one published level track. Without a level track the default one applies. A second definition for the same season, an unknown theme or level track, and every other field, such as a date or a coefficient, MUST be refused with a reason.

Needs: impl, test, test:seasons/fr-015-second, req:progression/fr-015#*, req:content-management/fr-014#*

#### FR-016: Changes of a definition

`req:seasons/fr-016#1`

Name, description and theme of a season MUST be changeable until the season is finalized. The level track of a season MUST only be changeable until 1 minute before its start, and then stay in force until its end. A change that breaks this MUST be refused with a reason and MUST leave the definition in force unchanged.

Needs: impl, test, test:seasons/fr-016-minute, test:seasons/fr-016-late

#### FR-017: Season without a definition

`req:seasons/fr-017#1`

A season without a definition MUST work with its month and year as its name, without a description, with the theme `classic` and with the default level track.

Needs: impl, test

#### FR-018: Page of the season

`req:seasons/fr-018#1`

The season page MUST show every visitor the name, description and theme of the running season, its end as an instant in their time zone together with the remark that the boundary is midnight in UTC, the time that is left, and what starts again and what stays. It MUST work with the keyboard alone and at a width of 320 pixels without horizontal scrolling, and the theme MUST NOT carry information that is not in the text.

Needs: impl, test, test:seasons/fr-018-loading, test:seasons/fr-018-keyboard, test:seasons/fr-018-phone

#### FR-019: Past seasons of a player

`req:seasons/fr-019#1`

The season page MUST list the finalized seasons of the signed-in player, newest first, 12 at a time, each with level, XP, place and the multiplier that followed. It MUST say so when a player has none, and when the last season is still being closed. A failure of this list MUST NOT hide the running season. A player MUST only get their own list, and a guest none.

Needs: impl, test, test:seasons/fr-019-empty, test:seasons/fr-019-failure, test:seasons/fr-019-guest

#### FR-020: Export and deletion

`req:seasons/fr-020#1`

The export of an account MUST contain its results of all finalized seasons. The deletion of an account MUST remove its results. An account that is deleted before the closing MUST NOT get a result, and the players behind it MUST move up.

Needs: impl, test, test:seasons/fr-020-race, req:player-identity/fr-016#*, req:player-identity/fr-017#*

#### FR-021: Copies of the page and search engines

`req:seasons/fr-021#1`

The season page MUST be offered to search engines with a title, a description and a canonical address that describe the running season and are there before any script runs. A copy of the page that is stored for guests MUST NOT be shown after the end of its season. The time left MUST be right to within 5 seconds once the page has started, also when it comes from such a copy. If the running season cannot be read, the page MUST show an error with a repeat, and MUST NOT be stored or listed.

Needs: impl, test, test:seasons/fr-021-end, test:seasons/fr-021-copy, test:seasons/fr-021-failure, req:lobby-content/fr-017#*, req:lobby-content/fr-018#*

### Key Entities

- **Season**: One calendar month in UTC. It is running, closing or finalized. Running and closing seasons can exist side by side.
- **Season definition**: Name, description, theme and level track of one season, made by an administrator. Optional.
- **Season result**: Level, XP and place of one player in one finalized season. It never changes.
- **Loyalty multiplier**: Factor in permille of one player for one season, derived from the result of the season before. It is final or not.
- **Finalization**: The one moment in which results, multipliers and announcement of a season take effect.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Finalized soon

`req:seasons/sc-001#1`

If every session charged in a season ends within the limit of its duration and nothing else is open, the season is finalized at most 20 minutes after its end.

Needs: test

#### SC-002: Fast closing

`req:seasons/sc-002#1`

With 10 000 players with XP, a season is finalized at most 60 seconds after its closing started, while a player can start and settle a session of the new season.

Needs: test

#### SC-003: The same result after every interruption

`req:seasons/sc-003#1`

A closing that is stopped after each of its steps and then repeated leads to the same results, multipliers and one announcement, with 0 differences to a closing without an interruption.

Needs: test

### Outcomes Checked by Hand

- **No surprise**: 4 of 5 people who never saw the page can say, with it open, which three things start again and when.

## Assumptions

- 007-game-sessions normally ends a paid session within 900 seconds after its charge, and later only after an interruption of the platform. The closing asks
  whether one is open and never relies on the time.
- 021-tournaments brings every tournament that ended into a final state without help, and gives its consequences the last millisecond
  before its end as their instant.
- 011-progression can list level, XP and the instant at which the XP was reached for all players of a season, and assigns XP to the
  season of its cause.
- The coefficients of the multiplier are hypotheses of the [economy model](../../docs/design/economy.md). No simulation ran yet.
- Achievements and quests with an end are not touched by the closing. Their owners decide about their expiry.
- An error in a finalized season cannot be corrected afterwards. A compensation is an adjustment of the balance in 008-wallet.
- The themes only change decoration. Their list grows with a release.

## Clarifications

### Session 2026-12-27

- Q: In which time zone does a month start? → A: UTC, for everybody at the same instant (decided by the design, delegated by the owner)
- Q: What happens to a session that is open at the end of the month? → A: It counts for the month of its charge, and the closing waits for it (decided by the design, delegated by the owner)
- Q: To which season does a tournament belong that ends at midnight on the first? → A: To the season before, because the interval of the tournament excludes its end (decided by the design, delegated by the owner)
- Q: Can a person force the closing? → A: No. The cause has to be repaired, because a forced closing would drop XP that a player earned (decided by the design, delegated by the owner)
- Q: Does a blocked player keep the multiplier? → A: Yes. A block removes the place, not the level (decided by the design, delegated by the owner)
- Q: Does the multiplier come from the last season played or from the season directly before? → A: From the season directly before (decided by the design, delegated by the owner)
- Q: When is the multiplier of a player final who registered after the season began? → A: Together with that of all others. It is 1000 permille before and after, so nothing changes for them (decided by the design, delegated by the owner)
- Q: May the page of a guest be stored? → A: Yes, for at most 60 seconds and never beyond the end of the season (decided by the design, delegated by the owner)
- Q: Until when can the level track be changed? → A: Until 1 minute before the start, so that no change is under way when the first XP is awarded (decided by the design, delegated by the owner)
- Q: What can an administrator change about a season? → A: Name, description, theme and level track. Boundaries and coefficients are fixed (decided by the design, delegated by the owner)

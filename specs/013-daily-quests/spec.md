# Feature Specification: Daily Quests

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Implemented. Review by a person is open

**Input**: The brief of the owner: personal daily quests that follow from how the player played lately, with one replacement a day, and
points and XP as rewards.

## Goal and Scope

Three small goals a day give a player a reason to come back. They fit the player: somebody who plays two sessions a day gets other
targets than somebody who plays ten. Each choice can be explained from the last 14 days.

**In scope**: the choice of the quests, their targets, progress, replacement, end and reward, the page for players and guests, and the
rules for the texts that administrators edit.

**Out of scope**, with the feature that owns it:

| Topic | Feature |
|---|---|
| Editing and publishing the texts, and who may do so | content-management |
| XP for a completed quest and for an active day | progression |
| Granting stitches | daily-rewards |
| Which games are offered | game-catalog |
| Stakes, results and settlement of sessions, the free refill of beads | game-sessions, wallet |
| Handing quests to a game in its frame | game-integration |
| Place of the quests in the lobby | lobby-content |

**Actors**: a player, a guest, an administrator who edits texts, and the platform itself, which reports settled sessions.

## Clarifications

### Session 2026-12-27

- Q: When are the quests of a day created? → A: When the player first asks for them, or with the first settled session of the day, whichever comes first (decided by the design, delegated by the owner)
- Q: What makes a quest personal? → A: Targets follow from the own median of the last 14 days within fixed limits, and games from how often they were played (decided by the design, delegated by the owner)
- Q: What does a player get who has hardly played? → A: With fewer than 5 settled sessions in the last 14 days, a fixed trio (decided by the design, delegated by the owner)
- Q: Can administrators invent quests? → A: No. They edit texts and switch kinds off. Conditions, targets and rewards are fixed, so that the economy stays calculable (decided by the design, delegated by the owner)
- Q: Must a player claim the reward? → A: No. It is granted on completion (decided by the design, delegated by the owner)
- Q: Are there quests for a season? → A: No. Every quest ends with its day. Goals for a season are the seasonal achievements of the achievements feature (decided by the design, delegated by the owner)
- Q: What happens when the game of a quest is no longer offered? → A: The unfinished quest is exchanged for free (decided by the design, delegated by the owner)
- Q: Does a session count that the player left early? → A: Yes. It was paid, and its stake is worth more than its share of the reward (decided by the design, delegated by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Complete a quest by playing (Priority: P1)

A player sees three quests, plays, and gets the reward of each completed quest at once.

**Why this priority**: It is the feature. The fixed trio is enough for it.

**Independent Test**: With a new account, settle sessions until all three quests of the fixed trio are completed, and compare the rewards.

**Acceptance Scenarios**:

1. **Given** a new player, **When** they open the quests, **Then** they see "2 sessions", "1000 performance in total" and "a performance of 500 in one session" with a progress of 0.
2. **Given** these quests, **When** a session with a performance of 520 is settled, **Then** the progress is 1 of 2 and 520 of 1000, and the third quest is completed with 150 stitches and the XP of a quest.
3. **Given** a completed quest, **When** more sessions are settled, **Then** nothing more is granted for it.
4. **Given** a player who has not opened the quests today, **When** they settle a session and then open them, **Then** the session has counted.

---

### User Story 2 - Get quests that fit (Priority: P1)

A regular player gets targets and games that follow from how they played in the last 14 days, and can read why.

**Why this priority**: The owner asked for personal quests. Without it they are the same for everybody.

**Independent Test**: Create histories with known medians and compare kinds, games and targets with the rules.

**Acceptance Scenarios**:

1. **Given** a player with a usual 4 sessions a day and a usual performance of 520, **When** a medium quest for total performance is created, **Then** its target is 1550.
2. **Given** a player whose usual performance in Meteor Rush is 560, **When** a hard quest for a performance in Meteor Rush is created, **Then** its target is 660.
3. **Given** a quest for the favourite game, **When** the player looks at it, **Then** it says that they played this game most often lately.
4. **Given** the same player, day, history and games, **When** the choice is computed again, **Then** it is the same.

---

### User Story 3 - Replace a quest (Priority: P2)

A player who does not like a quest replaces it, once a day.

**Why this priority**: It prevents frustration, but the quests work without it.

**Independent Test**: Replace one quest, then try a second one and a completed one.

**Acceptance Scenarios**:

1. **Given** three quests, one with progress, **When** the player replaces this one and confirms, **Then** a quest of the same difficulty and another kind takes its place with a progress of 0.
2. **Given** a used replacement, **When** the player tries another one on the same day, **Then** it is refused, and the quest stays.
3. **Given** a completed quest, **When** the player tries to replace it, **Then** it is refused, and the replacement of the day is still available.

---

### User Story 4 - Start a new day (Priority: P2)

At midnight in UTC the quests end and new ones are there. A session that is still running is not lost.

**Why this priority**: It makes the quests daily.

**Independent Test**: Charge a session before midnight, settle it after midnight, and open the quests.

**Acceptance Scenarios**:

1. **Given** an unfinished quest, **When** the day ends, **Then** it can no longer be completed by sessions of the new day, and three new quests are shown.
2. **Given** a session that was charged at 23:55 and completes a quest of this day, **When** it is settled at 00:05, **Then** the quest is completed and paid, and the quests of the new day are unchanged.

### Edge Cases

- Two requests, or a request and the report of a session, create the quests of a day at the same moment: there is one set of three (FR-002).
- The player has exactly 4 settled sessions in the 14 days: fixed trio. Exactly 5: personal quests (FR-007).
- The number of sessions or days is even: the lower of the two middle values is the median (FR-005).
- A performance of 0 in all sessions: the targets for performance are the lower limits (FR-005).
- A very active player with 40 sessions a day: the targets are those of a player with 8 (FR-005).
- Only one game is offered: no quest for different games or a rarely played game (FR-004, FR-006).
- Two games were played equally often: the one played last is the favourite (FR-006).
- None of the games that the player played lately is offered: kinds that need a favourite game are left out, and a difficulty without a possible kind gets the quest of the fixed trio (FR-006, FR-007).
- No game is offered at all: there are no quests, the page says so, and they are created when a game is offered on the same day (FR-008).
- A game is withdrawn during the day: its unfinished quest is exchanged, its completed quest stays (FR-009).
- One session fulfils all three quests: all three are paid (FR-011, FR-012).
- The report of a session arrives twice: it counts once (FR-013).
- The reward cannot be granted at the moment: neither progress nor completion is recorded, and the report is processed again later (FR-013).
- The report of a session stays unprocessed for 36 days, and its quests were completed meanwhile: its day is still stored, and nothing is paid a second time (FR-013).
- The result of a session is shown, and its report is processed more than 10 seconds after the settlement: the result says nothing about quests, and the page of the quests shows them completed (FR-018).
- A session is refunded after a technical failure: it counts for nothing (FR-010).
- The player replaces a quest while a paid session is open: the session counts for the two other quests and not for the new one (FR-015).
- A session that completes a quest is settled at the same moment as the replacement of this quest is requested: if it was settled first, the quest is completed and the replacement is refused; otherwise the quest is replaced and earns nothing (FR-013, FR-014).
- The replacement is requested twice with the same confirmation: one replacement, and the same answer (FR-014).
- No other kind is possible: the replacement is refused, the quest stays, and the replacement is not used up (FR-014).
- A session is charged on a day without quests and settled after midnight: the quests of the day of the charge are created and count it (FR-002, FR-016).
- A session of yesterday is settled after the quests of today were created: the quests of today do not change (FR-003).
- The page stays open over midnight: it shows the new quests, or says that a new day has started, before the player can replace something (FR-014, FR-016).
- The player has fewer than 10 beads: the quests stay possible after the free refill (FR-008).
- The platform starts for the first time and accepts its six built-in definitions one after the other: a kind without a definition counts as switched on, so none is refused (FR-019).
- An administrator switches a kind off: quests of today stay, and new ones no longer use the kind (FR-019).
- An account is deleted before a report is processed: the report has no effect and does not hold up others (FR-020).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Three quests a day

`req:daily-quests/fr-001#1`

Every player MUST have exactly three quests for each day in UTC on which quests were created: one easy, one medium and one hard. As long as the rules allow it, the three MUST be of different kinds.

Needs: impl, test

#### FR-002: Creation

`req:daily-quests/fr-002#1`

The quests of a day MUST be created once, when the player first asks for them on this day, or when the first settled session that was charged on this day is processed. Every session charged on the day MUST count from the start of the day, also when it was settled before the player first looked.

Needs: impl, test, test:daily-quests/fr-002-concurrent, test:daily-quests/fr-002-late

#### FR-003: Repeatable choice

`req:daily-quests/fr-003#1`

The choice MUST depend only on the account, the day, the settled paid sessions charged in the 14 days before this day, and the games and kinds available at the creation. The same input MUST give the same quests. Once created, quests MUST NOT change, except by a replacement or an exchange.

Needs: impl, test

#### FR-004: Kinds

`req:daily-quests/fr-004#1`

Every quest MUST be of one of these kinds:

| Kind | Condition | Possible when |
|---|---|---|
| `play_sessions` | Settle N sessions of any game | always |
| `total_performance` | Collect a performance of N in all sessions together | always |
| `reach_performance` | Reach a performance of N in one session of a named game | a favourite game exists |
| `favourite_game` | Settle N sessions of the favourite game | a favourite game exists |
| `rare_game` | Settle N sessions of a rarely played game | at least 2 games are offered |
| `different_games` | Settle a session in each of N different games | at least N games are offered, never as an easy quest |

The kind of each quest MUST be chosen with equal chances from the possible kinds that are switched on and that no other quest of this day has.

Needs: impl, test, test:daily-quests/fr-004-one-game

#### FR-005: Targets

`req:daily-quests/fr-005#1`

The target N MUST follow from this table. `s` is the median of the number of sessions on the days with at least one session, but at most 8, `m` the median performance of all sessions, and `g` the median performance in the named game, or `m` with fewer than 3 sessions in it, always within the 14 days before. With an even number of values, the lower middle value is the median. Results are rounded down, then kept within the limits in brackets.

| Kind | Easy | Medium | Hard |
|---|---|---|---|
| `play_sessions` | `s / 2` (2 to 4) | `s` (3 to 6) | `3 × s / 2` (5 to 10) |
| `total_performance`, down to a multiple of 50 | `s × m / 2` (200 to 1500) | `3 × s × m / 4` (500 to 3000) | `5 × s × m / 4` (1000 to 5000) |
| `reach_performance`, down to a multiple of 10 | `g − 150` (50 to 500) | `g` (100 to 700) | `g + 100` (200 to 850) |
| `favourite_game` | `s / 3` (1 to 3) | `s / 2` (2 to 4) | `s` (4 to 8) |
| `rare_game` | 1 | 2 | 3 |
| `different_games` | not used | 2 | 3 |

Needs: impl, test, test:daily-quests/fr-005-median, test:daily-quests/fr-005-limits

#### FR-006: Choice of games

`req:daily-quests/fr-006#1`

The favourite game MUST be the offered game with the most sessions in the 14 days before, and with equal numbers the one played last. The rarely played game MUST be the offered game other than the favourite with the fewest sessions, with equal numbers the one not played for the longest time, and then the first by identifier. The game of `reach_performance` MUST be chosen with equal chances from the offered games with at least 3 sessions, or be the favourite if there is none.

Needs: impl, test

#### FR-007: Fixed trio

`req:daily-quests/fr-007#1`

A player with fewer than 5 settled paid sessions in the 14 days before MUST get this trio: easy, 2 sessions of any game; medium, a performance of 1000 in total; hard, a performance of 500 in one session of any game. If no kind is possible for a difficulty, the quest of the trio with this difficulty MUST be used.

Needs: impl, test, test:daily-quests/fr-007-boundary, test:daily-quests/fr-007-fallback

#### FR-008: Quests that can be fulfilled

`req:daily-quests/fr-008#1`

A quest MUST only name games that are offered at its creation, MUST count sessions with every stake including the smallest one, and MUST NOT ask for a purchase, a continue, a tournament or a higher stake. While no game is offered, no quests MUST be created.

Needs: impl, test, req:game-catalog/fr-006#*, test:daily-quests/fr-008-empty

#### FR-009: Exchange for a withdrawn game

`req:daily-quests/fr-009#1`

If the game named by an unfinished quest is no longer offered, the quest MUST be exchanged for one of the same difficulty the next time the player asks for the quests. The exchange follows the rules of a replacement for the new quest, falls back to the fixed trio, and MUST NOT use up the replacement of the day.

Needs: impl, test

#### FR-010: What counts

`req:daily-quests/fr-010#1`

Only settled paid sessions that were charged on the day of the quest MUST count, whatever their end. Demo sessions and refunded sessions MUST NOT count.

Needs: impl, test, req:game-sessions/fr-019#*

#### FR-011: Progress

`req:daily-quests/fr-011#1`

A session MUST count for every unfinished quest of its day whose condition it meets. The progress of `reach_performance` MUST be the best performance so far, and that of all other kinds the number or sum. The progress shown MUST NOT exceed the target.

Needs: impl, test, test:daily-quests/fr-011-together

#### FR-012: Reward

`req:daily-quests/fr-012#1`

A completed quest MUST grant, without an action of the player, 60 stitches if it is easy, 90 if it is medium and 150 if it is hard, and the XP that progression defines for a quest. A reward MUST NOT contain beads or items.

Needs: impl, test, req:daily-rewards/fr-012#*, req:progression/fr-003#*

#### FR-013: Complete and repeatable processing

`req:daily-quests/fr-013#1`

The progress, the completion and the reward that follow from one session MUST be recorded together or not at all. Each session MUST count once for a quest, and each quest MUST be paid at most once, however often and in whatever order sessions are reported.

Needs: impl, test, test:daily-quests/fr-013-rollback, test:daily-quests/fr-013-retention

#### FR-014: One replacement a day

`req:daily-quests/fr-014#1`

A player MUST be able to replace one unfinished quest for each day, after confirming that its progress is lost. A second replacement, the replacement of a completed quest and that of a quest of another day MUST be refused without a change. If no other kind is possible, the replacement MUST be refused and stay available. Repeating the same request MUST give the same answer.

Needs: impl, test, test:daily-quests/fr-014-repeat, test:daily-quests/fr-014-race, test:daily-quests/fr-014-none, test:daily-quests/fr-014-keyboard

#### FR-015: The new quest

`req:daily-quests/fr-015#1`

The new quest MUST have the difficulty of the replaced one and a kind that none of the three quests of this moment has, including the replaced one. It MUST start with a progress of 0 and only count sessions that are charged after the replacement.

Needs: impl, test, test:daily-quests/fr-015-open-session

#### FR-016: End of the day

`req:daily-quests/fr-016#1`

Quests MUST end at 00:00 UTC, and unfinished ones expire without a reward. A session that was charged before MUST still count for the quests of the day of its charge when it is settled later, and a reward MUST then belong to that day and its season.

Needs: impl, test, test:daily-quests/fr-016-late

#### FR-017: Page of the quests

`req:daily-quests/fr-017#1`

A player MUST see for each quest of the day its condition, difficulty, progress and target, its reward, whether it is completed, and one sentence about why it was chosen. The page MUST show the time until the end of the day and whether the replacement is available. A guest MUST see what quests are and a way to register or sign in, and MUST NOT see example progress.

Needs: impl, test, test:daily-quests/fr-017-page, test:daily-quests/fr-017-page-loading, test:daily-quests/fr-017-page-guest

#### FR-018: News after a session

`req:daily-quests/fr-018#1`

While all parts of the platform work, progress and rewards MUST be recorded within 5 seconds of the settlement. Within 10 seconds of the settlement, the platform MUST name completed quests and their rewards with the result of this session, without loading the page again, and MUST announce each of them once to assistive technology.

Needs: impl, test, test:daily-quests/fr-018-late

#### FR-019: Texts and kinds from administrators

`req:daily-quests/fr-019#1`

An administrator MUST be able to change the text of each kind and to switch kinds off for quests that are created later. A change MUST be refused, with the reason, if a text lacks the target or, for a kind that names a game, the game, if the English text is missing, or if fewer than three of `play_sessions`, `total_performance`, `reach_performance` and `favourite_game` stay switched on. A kind without a definition counts as switched on. Conditions, targets and rewards MUST NOT be editable. There MUST be at most one definition for each kind. Without any change by an administrator, built-in texts MUST be used, and all kinds are on. The fixed trio MUST NOT be affected by switching kinds off.

Needs: impl, test, req:content-management/fr-010#*, test:daily-quests/fr-019-shipped

#### FR-020: Deletion and export of an account

`req:daily-quests/fr-020#1`

The export of an account MUST contain its stored quests with their progress. The deletion of an account MUST remove them, and a session that is processed later MUST have no effect for this account.

Needs: impl, test, req:player-identity/fr-016#*, req:player-identity/fr-017#*

### Key Entities

- **Quest**: one goal of one player for one day, with difficulty, kind, game if it names one, target, progress, the reason for its choice, and its state: open, completed, replaced, exchanged or expired.
- **Day of quests**: the three current quests of a player for one day in UTC, and whether the replacement was used.
- **Kind**: one of the six conditions, with its texts and whether it is switched on.
- **History**: the settled paid sessions that were charged in the 14 days before a day, with game, performance and instant of the charge. It belongs to the game sessions.

### Example

A player settled 24 sessions on 6 of the last 14 days, usually 4 a day, with a median performance of 520. 15 sessions were Meteor Rush with a median of 560, 9 were Memory
Grid, and Dungeon Run was never played.

| Difficulty | Kind | Calculation | Quest | Reason that is shown |
|---|---|---|---|---|
| Easy | `rare_game` | fixed | 1 session of Dungeon Run | You have not played this game lately |
| Medium | `total_performance` | `3 × 4 × 520 / 4 = 1560`, down to 1550 | 1550 performance in total | Fits your usual day |
| Hard | `reach_performance` | `560 + 100 = 660` | 660 in one session of Meteor Rush | A little above your usual result |

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Valid quests for every history

`req:daily-quests/sc-001#1`

For at least 1000 generated histories with 0 to 40 sessions a day and 1 to 10 offered games, every creation gives three quests that follow the rules for kinds, games and limits, and a second computation gives the same three.

Needs: test

#### SC-002: Affordable days

`req:daily-quests/sc-002#1`

For every generated history with a median performance of at least 100, a player who repeats this median in every session can complete each quest that does not ask for a higher performance with at most 10 sessions, which are 100 beads at the smallest stake.

Needs: test

### Outcomes Checked by Hand

- **Fitting difficulty**: after four weeks of operation, players with personal quests complete about 80 % of the easy, 50 % of the medium and 25 % of the hard quests on days on
  which they play. These shares are hypotheses. A difference of more than 15 points is a reason to change the targets.

## Assumptions

- Accounts, the catalog, paid sessions, progression and the granting of rewards exist as their features define them.
- The report about a settled session names the account, the game, the performance and the instant of the charge.
- The free refill of the wallet lets a player without beads play again, so quests need no own help for this case.
- A quest is worth less than the stakes it takes. Leaving sessions early to complete quests therefore gains nothing.
- One boundary of the day in UTC for everybody is accepted, although it is not midnight for most players. The page shows the remaining time.
- Quests of past days are not shown to players, and are stored for 35 days, and longer while a report about a
  session from before the end of such a day is waiting.
- Quests for a week or a season, quests for groups, and a series of days as a condition are not planned.

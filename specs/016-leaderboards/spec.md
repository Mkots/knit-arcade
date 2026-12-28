# Feature Specification: Leaderboards

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Implemented. Review by a person is open

**Input**: The brief of the owner: a global ranking of the players by the XP of the season, and a ranking on the page of each game.

## Goal and Scope

Players compare themselves with others: in the whole arcade by the XP of the season, and in a single game by their best score. A ranking is
only a view of data that exists elsewhere. It can be lost and built again, and nothing is paid because of what it shows.

| In scope | Out of scope, and who owns it |
|---|---|
| Order and places of the season ranking and of the ranking of a game | How XP comes about: progression. How a score comes about: the game and game sessions |
| The first places, the own place and its neighbours | Standings and prizes of a tournament: tournaments |
| Keeping the rankings current, and building them again after a loss | The final results of a season and their closing: seasons |
| Pages and sections with rankings | The public profile behind a name: player profile. The rest of the page of a game: game catalog |

**Actors**: guests and players who read, and the operator who relies on the repair without help.

## Clarifications

### Session 2026-12-27

- Q: Who is ahead with the same XP? → A: The player who reached it earlier. If that is equal too, the one with the lower account identifier, so that the order never changes by chance (decided by the design, delegated by the owner)
- Q: Which score counts in the ranking of a game? → A: The best single score of the season. It measures skill, and neither the stake nor the number of attempts adds up (decided by the design, delegated by the owner)
- Q: Who is in a ranking? → A: In the season ranking everybody with at least 1 XP, in that of a game everybody with a score of at least 1. Blocked and deleted accounts are left out (decided by the design, delegated by the owner)
- Q: Do places of a finished season move up when an account is blocked or deleted later? → A: No. The results are final. The place stays with the text "Former player" and without level and XP, the same for both, so that nobody can tell a block from a deletion (decided by the design, delegated by the owner)
- Q: Where are the rankings? → A: On a page of their own with one view for the season and one for each game. The page of a game shows the first 10 places and leads there (decided by the design, delegated by the owner)
- Q: Can rankings of a game be opened for earlier seasons? → A: No. They show the current season, and the season ranking also shows finished ones (decided by the design, delegated by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See the season ranking (Priority: P1)

A visitor opens the ranking and sees the 100 best players of the season. A player also sees their own place and who is close to them.

**Why this priority**: The owner asked for the global ranking, and the own place is what most players look for.

**Independent Test**: Prepare 150 players with known XP and compare the page as a guest, as the 1st, the 100th and the 130th player.

**Acceptance Scenarios**:

1. **Given** 150 players with XP, **When** a guest opens the ranking, **Then** they see the places 1 to 100 with nickname, appearance, level and XP.
2. **Given** a player on place 130, **When** they open the ranking, **Then** they also see the places 128 to 132, with their own marked.
3. **Given** two players with 500 XP, **When** one reached them a minute earlier, **Then** that one is ahead.
4. **Given** a player without XP in this season, **When** they open the ranking, **Then** they read that they have no place yet and how to get one.

---

### User Story 2 - See the ranking of a game (Priority: P1)

A visitor sees the best scores of the season on the page of a game, and a player sees their own best score.

**Why this priority**: It is a fixed part of the page of a game, and the only ranking for skill.

**Independent Test**: Settle several sessions of several players in one game and compare the ranking.

**Acceptance Scenarios**:

1. **Given** a player with scores of 300, 900 and 700, **When** somebody opens the ranking of the game, **Then** the player is listed once with 900.
2. **Given** 60 players with a score, **When** the player on place 55 opens the page, **Then** they see the places 1 to 50, and their own place and score.
3. **Given** a demo session with a high score, **When** it ends, **Then** no ranking changes.

---

### User Story 3 - Rely on the ranking (Priority: P1)

A player gets XP or a better score and finds it in the ranking a moment later, also after a failure of the platform behind it.

**Why this priority**: A ranking that lags or lies is worse than none.

**Independent Test**: Empty the store of the rankings while players get XP, and compare the ranking with the lasting data.

**Acceptance Scenarios**:

1. **Given** a ranking that was read, **When** a player gets XP that changes places, **Then** a reading 5 seconds later shows the new places.
2. **Given** a ranking with 10 000 players, **When** its store loses everything, **Then** visitors still see the first 100 correctly, and the ranking is complete again within 30 seconds.
3. **Given** a blocked player on place 3, **When** the block starts, **Then** they disappear and the others move up.

---

### User Story 4 - Look back at a finished season (Priority: P2)

A visitor opens an earlier season and sees how it ended.

**Why this priority**: Results that disappear on the first of a month are worth less.

**Independent Test**: Finalize a season, award XP in the next one, and compare the result of the finished one before and after.

**Acceptance Scenarios**:

1. **Given** a finished season, **When** a visitor opens it, **Then** they see its final places, marked as final.
2. **Given** a season that ended a few minutes ago and is not final, **When** a visitor opens it, **Then** the ranking is marked as provisional.

---

### Edge Cases

- Nobody has XP in the season or a score in the game yet: the ranking says so and names the way to the first place (FR-010).
- Fewer than 100 players have a place: all are listed, without empty rows (FR-002).
- The own place is 1, 2 or the last one: only the neighbours that exist are shown (FR-003).
- The own place is within the first 100: it is marked there, and no second list is shown (FR-003).
- Two players have the same XP reached at the same instant: the order is the same on every reading and after a rebuild (FR-001).
- A player repeats their best score later: the earlier one keeps its instant and its place (FR-005).
- A session is charged in the old season and settled in the new one: its score and XP change only the old season (FR-006, FR-012).
- A session is abandoned with a score: the score counts. A refunded session does not (FR-006).
- A report of an award arrives twice, or an older one after a newer one: the ranking still shows the present XP (FR-007).
- The store of the rankings is empty, was restarted or lost a part: the rankings are rebuilt without help (FR-008).
- XP is awarded while the ranking is being rebuilt: it is in the finished ranking (FR-008).
- The store is emptied, and an award arrives before anybody reads: the ranking shows all players and not only the one with the award (FR-009).
- The store is emptied while a ranking is being rebuilt: the unfinished one is dropped and never shown (FR-008).
- Taking over the sessions from before this feature stops in the middle: it is done again until it is complete (FR-006).
- An account was deleted before its earlier sessions are taken over: it gets no score (FR-017).
- The store of the rankings cannot be reached at all: the rankings are read from the lasting data (FR-009).
- The lasting data cannot be reached: the ranking says that it is unavailable and offers to try again, and the rest of the page works (FR-010).
- A block with an end expires: the player is back at the place that follows from their XP (FR-011).
- An account is deleted that is part of a finished season: the place stays with the text "Former player", without level, XP and link (FR-011, FR-013).
- A season in the future, before the start of the platform or in a wrong form is asked for: it is not found (FR-013).
- A ranking of an unknown or hidden game is asked for: it is not found (FR-005).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Order of the season ranking

`req:leaderboards/fr-001#1`

The season ranking MUST contain every player with at least 1 XP in the season who is neither blocked nor deleted. It MUST be ordered by XP from high to low, then by the earlier instant at which the present XP was reached, then by the lower account identifier. Each player MUST have a place of their own, without gaps.

Needs: impl, test, test:leaderboards/fr-001-tie

#### FR-002: First places of the season

`req:leaderboards/fr-002#1`

Everybody, also a guest, MUST be able to see the places 1 to 100 of the current season, each with place, nickname, equipped appearance, level and XP, and a link to the public profile.

Needs: impl, test, req:player-profile/fr-017#*

#### FR-003: Own place in the season

`req:leaderboards/fr-003#1`

A player with a place MUST see it, together with up to 2 players directly before and up to 2 directly after them. If the place is within the first 100, it MUST be marked there instead. A player without a place MUST be told so.

Needs: impl, test, test:leaderboards/fr-003-border, test:leaderboards/fr-003-last, test:leaderboards/fr-003-none

#### FR-004: Current within 5 seconds

`req:leaderboards/fr-004#1`

A change of XP, of a best score, or of a block or a deletion MUST be visible in a ranking that is read 5 seconds after it was stored.

Needs: impl, test, req:progression/fr-017#*

#### FR-005: Ranking of a game

`req:leaderboards/fr-005#1`

Everybody MUST be able to see the first 50 players of a published game in the current season, each once, with place, nickname, equipped appearance and best score. The order MUST be the best score from high to low, then the earlier settlement of the session with that score, then the lower account identifier. For any other game the answer MUST be that it was not found.

Needs: impl, test, test:leaderboards/fr-005-tie, test:leaderboards/fr-005-hidden

#### FR-006: Scores that count

`req:leaderboards/fr-006#1`

Only the score of a settled paid session MUST count for the ranking of a game, in the season of its charge and if it is at least 1. An abandoned session that was settled MUST count. Demo sessions and refunded sessions MUST NOT.
Sessions of the running season that were settled before this feature was introduced MUST count as well, also if taking them over was interrupted.

Needs: impl, test, test:leaderboards/fr-006-late, test:leaderboards/fr-006-fill, req:game-sessions/fr-019#*

#### FR-007: Rankings are only a view

`req:leaderboards/fr-007#1`

Each entry MUST follow from the lasting data of the platform. A report that arrives repeatedly, late or in another order MUST NOT lead to a wrong entry. No reward, prize or final result may be decided by the stored ranking.

Needs: impl, test

#### FR-008: Rebuild without help

`req:leaderboards/fr-008#1`

A stored season ranking that is missing or incomplete MUST be built again from the lasting data without a person, and also after every start of the platform. Changes during the rebuild MUST be part of the result. The new ranking MUST become visible in one step. The best scores of a game MUST NOT be lost with this store.

Needs: impl, test, test:leaderboards/fr-008-partial, test:leaderboards/fr-008-rebuild

#### FR-009: Reading during a rebuild

`req:leaderboards/fr-009#1`

While a ranking is being rebuilt or its store is unavailable, the first places and the own place MUST still be shown correctly from the lasting data. An incomplete ranking MUST never be shown.

Needs: impl, test, test:leaderboards/fr-009-award

#### FR-010: Empty and unavailable rankings

`req:leaderboards/fr-010#1`

A ranking without entries MUST say that nobody has a place yet, and what leads to one. A ranking that cannot be read MUST say so and offer to try again, while everything else on the page keeps working.

Needs: impl, test, test:leaderboards/fr-010-unavailable

#### FR-011: Blocked and deleted players

`req:leaderboards/fr-011#1`

A blocked or deleted player MUST NOT appear in a ranking of the current season, and those behind them MUST move up. After the end of a block the player MUST return to the place that follows from their XP or score.

Needs: impl, test, test:leaderboards/fr-011-expired, req:player-identity/fr-019#*

#### FR-012: Change of the season

`req:leaderboards/fr-012#1`

At 00:00 UTC on the first of a month all rankings MUST show the new season, starting without entries. Until the results of the season before are final, its ranking MUST stay available, still follow late settlements, and be marked as provisional.

Needs: impl, test, req:seasons/fr-003#*

#### FR-013: Finished seasons

`req:leaderboards/fr-013#1`

Everybody MUST be able to see the first 100 places of a finished season, and a player their own, exactly as they were finalized and marked as final. Later XP, blocks and deletions MUST NOT change a place. The place of a player who is blocked or deleted now MUST show the text "Former player" without level, XP and link. Any other season MUST be answered as not found.

Needs: impl, test, test:leaderboards/fr-013-hidden, test:leaderboards/fr-013-unknown, req:seasons/fr-010#*

#### FR-014: Public data only

`req:leaderboards/fr-014#1`

A ranking MUST NOT contain an identifier of an account, an email address, a balance, or the time of the latest activity. The own place MUST only be sent to the player it belongs to, and MUST NOT be stored in a shared cache.

Needs: impl, test

#### FR-015: Explanation of the rankings

`req:leaderboards/fr-015#1`

The season ranking MUST say in one sentence that it follows from XP, so that spend and time played matter. The ranking of a game MUST say that only the best score counts, and neither the stake nor the number of attempts. Both MUST show until when the season runs.

Needs: impl, test

#### FR-016: Usable for everybody

`req:leaderboards/fr-016#1`

A ranking MUST be readable as a table by assistive technology, MUST mark the own entry with text and not only with a color, and MUST be usable with a keyboard and at a width of 320 pixels without scrolling sideways.

Needs: impl, test

#### FR-017: Export and deletion

`req:leaderboards/fr-017#1`

The export of an account MUST contain its stored best scores with game and season. The deletion of an account MUST remove them, and neither a report that arrives later nor the takeover of earlier sessions may create them again.

Needs: impl, test, test:leaderboards/fr-017-fill, req:player-identity/fr-016#*, req:player-identity/fr-017#*

#### FR-018: Search engines

`req:leaderboards/fr-018#1`

Search engines MUST be told that they may list the ranking of the current season, with its title, description and one address without parameters. They MUST be told not to list the ranking of a game, the ranking of a season that was asked for by name, and a ranking that cannot be read.

Needs: impl, test, req:lobby-content/fr-017#*, req:lobby-content/fr-018#*

### Key Entities

- **Season ranking**: All players with XP in one season, in their order. It is provisional until the season is final.
- **Game ranking**: The best score of each player in one game and one season.
- **Entry**: The place of one player, with what is public about them, and the XP and level or the score.
- **Final result**: The place, level and XP of a player at the end of a season. It belongs to seasons and is only shown here. If it was removed with the account, its place is known from the gap that it left.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Rebuild in time

`req:leaderboards/sc-001#1`

After the loss of all stored rankings, a season ranking with 10 000 players is complete again within 30 seconds, and no reading in between shows a wrong place.

Needs: test

#### SC-002: Equal to the lasting data

`req:leaderboards/sc-002#2`

For every generated sequence of awards, repetitions, blocks and rebuilds, at least 200 in an automatic run and 5000 in the complete run of [028 platform-quality](../028-platform-quality/spec.md#fr-001-layers-and-their-moments), the ranking has the same players in the same order as the sorted lasting data.

Needs: test

### Outcomes Checked by Hand

- **Understanding**: a player can say after reading the page why somebody with a lower skill can be ahead of them in the season ranking.

## Assumptions

- Progression keeps the XP of each player and season with the instant at which it was reached, and reports each award.
- Game sessions keeps each settled session with score, charge and settlement, and reports each settlement.
- Player identity can tell which accounts are blocked at a given instant. A block with an end expires without a report, so the rankings
  have to ask.
- Seasons finalizes the places with the order of this feature, and leaves out accounts that are blocked or deleted at that moment.
- Up to 10 000 players with XP in a season are expected. More need a new look at the limits.
- Rankings by country, among friends, for all time or for each week are out of scope.
- Rankings grant nothing. Rewards for places exist only in tournaments.

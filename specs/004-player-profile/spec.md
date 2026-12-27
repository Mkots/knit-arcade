# Feature Specification: Player Profile

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: In implementation. Review by a person is open

**Not implemented yet**: FR-005, FR-012

**Input**: The brief of the owner: a public profile with avatars, frames and backgrounds from a collection, with statistics for each game and
the history of tournaments.

## Goal and Scope

A player has one public page that shows who they are in the arcade and what they reached there. The player chooses how it looks from the
items they own. Everybody can look at it, and nobody learns anything private from it.

**In scope**: the chosen avatar, frame and background, the public page of a player, the own profile with its editor, statistics for each
game, and the history of tournaments.

**Out of scope**, with the feature that owns it:

| Subject | Feature |
|---|---|
| Nickname, account, settings of the account, blocks, deletion and export as a whole | player-identity |
| Items, their pictures, the starter set, ownership, purchase | shop |
| Titles and states of games | game-catalog |
| Results of sessions, and what counts as settled | game-sessions |
| Levels | progression |
| Definitions, progress and tiers of achievements | achievements |
| Tournaments and their places | tournaments |
| Rankings | leaderboards |

**Actors**: a guest and a player as visitors of a profile, and a player as the owner of one. Administrators have no function here.
They work in the content management.

## Clarifications

### Session 2026-12-27

- Q: What does a new player look like before they choose something? → A: They wear the default avatar, frame and background of the starter set (decided by the design, delegated by the owner).
- Q: Is a profile private on request? → A: No. The public fields are few and fixed, and there is no setting for them (decided by the design, delegated by the owner).
- Q: What does a visitor see for a blocked, deleted or unknown nickname? → A: The same neutral page for all three, so that it reveals neither a block nor a deletion (decided by the design, delegated by the owner).
- Q: Which period do the statistics of a game cover? → A: All paid sessions since the registration. The best score of a season belongs to the rankings (decided by the design, delegated by the owner).
- Q: How much of the history of tournaments is public? → A: The last 50 finalized tournaments with a place, 10 on each page (decided by the design, delegated by the owner).
- Q: Does the profile show achievements? → A: Yes, the highest tier of each unlocked achievement, without progress and without dates (decided by the design, delegated by the owner).
- Q: What does a guest find at the own profile? → A: An explanation of what a profile offers, with ways to sign in and to register. They are not sent away without a word (decided by the design, delegated by the owner).
- Q: What happens when two tabs save a different appearance? → A: The last saved one wins as a whole. Nothing of value is at stake (decided by the design, delegated by the owner).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Look at a player (Priority: P1)

A visitor follows a nickname, for example from a ranking, and sees the page of this player: their appearance, their level, their results in each game and their achievements.

**Why this priority**: It is the purpose of the profile. Without it a chosen appearance has no audience.

**Independent Test**: Create a player with settled sessions in two games, open the page as a guest, and compare it with the prepared data.

**Acceptance Scenarios**:

1. **Given** a player with settled paid sessions in two games, **When** a guest opens the profile, **Then** both games are listed with number of sessions, best score and best performance.
2. **Given** the same profile, **When** another player opens it, **Then** they see exactly what the guest sees.
3. **Given** a new player without any session, **When** a guest opens the profile, **Then** it shows the default appearance, level 1 and one friendly sentence in place of each empty list.
4. **Given** a blocked player, **When** somebody opens the profile, **Then** they get the same answer as for a nickname that does not exist.

---

### User Story 2 - Choose the own appearance (Priority: P1)

A player opens their profile, tries an avatar, a frame and a background from the items they own, and saves the combination.

**Why this priority**: It is what items are for, and items are what stitches are for.

**Independent Test**: Give a player one item of each type, choose them with the keyboard, save, and open the public page as a guest.

**Acceptance Scenarios**:

1. **Given** a player who owns a second avatar, **When** they select it, **Then** a preview shows it, and the public profile is unchanged until they save.
2. **Given** a changed selection, **When** they save, **Then** the public profile shows it at the next load.
3. **Given** an item that the player does not own, **When** a request tries to equip it, **Then** it is refused, and the appearance is as before.
4. **Given** an equipped item that was withdrawn from sale, **When** somebody opens the profile, **Then** the item is still shown.
5. **Given** a guest, **When** they open the own profile, **Then** they read what a profile offers, and after signing in or registering from there they are back on it.

---

### User Story 3 - Look back at tournaments (Priority: P2)

A visitor sees in which tournaments a player took part and which places they reached.

**Why this priority**: It rewards participation for longer than the tournament lasts, but the profile is useful without it.

**Independent Test**: Finalize a tournament with four prepared players and compare the entry on each of their profiles with the result.

**Acceptance Scenarios**:

1. **Given** a finalized tournament with four participants, **When** a guest opens the profile of the winner, **Then** it lists the name, the games, place 1 of 4 and the date.
2. **Given** a player with 23 finalized tournaments, **When** a visitor goes through the history, **Then** there are three pages with 10, 10 and 3 entries, the newest first.
3. **Given** a cancelled tournament, **When** a visitor opens the profile of somebody who entered it, **Then** it is not listed.

---

### Edge Cases

- A guest opens the own profile, for example from the navigation: an explanation with ways to sign in and to register, and no error (FR-018).
- The nickname in the address has other upper and lower case: the same profile is shown (FR-006).
- The nickname has characters or a length that no nickname can have: the neutral answer, without an error (FR-007).
- A block ends: the profile is public again without any action (FR-007).
- Two tabs save different appearances at the same time: the later one is stored completely, and never a mixture of both (FR-002).
- A request equips an avatar as a frame, or an item that does not exist: it is refused, and nothing of the request is stored (FR-003).
- A request has one owned item and one that is not owned: it is refused as a whole (FR-003).
- The equipped item was withdrawn from sale: it stays equipped and can be chosen again (FR-002).
- The picture of an item cannot be loaded: a neutral picture of the same size takes its place, and the nickname stays readable (FR-015).
- The same settlement is reported twice: the session counts once (FR-009).
- Two settlements arrive in the reverse order: the statistics are the same (FR-009).
- A session with score 0 is settled: it counts as a session, and the best score is 0 (FR-008).
- A paid session is refunded, or somebody plays a demo: neither appears (FR-008).
- A game is hidden or retired: its statistics stay, with its title and without a link to play (FR-008).
- A game was never played by this player: it is not listed (FR-008).
- A participant had no valid attempt, or was excluded from the places: the tournament is not in their history (FR-011).
- A player reaches a 51st tournament: the oldest is no longer shown (FR-011).
- A tournament ends at 00:00: the day before is shown, because its last instant belongs to that day (FR-011).
- A season begins: the profile shows level 1 of the new season, and statistics, history and achievements are unchanged (FR-005).
- An unlocked achievement of a past season ended: its tier stays on the profile (FR-012).
- One part of the page has no data because its source fails: the other parts are shown, and this one offers another try (FR-015).
- The account is deleted while its owner saves an appearance: either the appearance is stored and then removed with the account, or the request is refused (FR-016).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: First appearance

`req:player-profile/fr-001#1`

Every new player MUST have a complete appearance from the first moment: the avatar, frame and background that the starter set of the shop marks as default.

Needs: impl, test, req:shop/fr-012#*

#### FR-002: Choosing an appearance

`req:player-profile/fr-002#1`

A player MUST be able to choose exactly one avatar, one frame and one background from the items they own and the starter set. One command names all three, and stores them together or not at all. Of two commands the later one wins as a whole. An item that is no longer for sale can still be chosen.

Needs: impl, test, test:player-profile/fr-002-tabs

#### FR-003: Only owned items

`req:player-profile/fr-003#1`

System MUST refuse an appearance with an item that the player neither owns nor has through the starter set, that does not exist, or whose type does not fit its place. The answer MUST name the place that is wrong, and the stored appearance MUST stay as it was.

Needs: impl, test, test:player-profile/fr-003-place, test:player-profile/fr-003-whole, req:shop/fr-010#*

#### FR-004: Public fields

`req:player-profile/fr-004#1`

A public profile MUST consist of exactly these fields: nickname, avatar, frame, background, level in the current season, month and year of the registration, statistics for each game (FR-008), history of tournaments (FR-011) and achievements (FR-012). It MUST NOT contain or hint at anything else, in particular no email address, balance, identifier of the account, sign-in, last activity, stake or payout.

Needs: impl, test, test:player-profile/fr-004-empty

#### FR-005: Level on the profile

`req:player-profile/fr-005#1`

The profile MUST show the level of the player in the season that is current at the moment of the request, together with the name of this season. A player without XP in this season has level 1.

Needs: impl, test, test:player-profile/fr-005-season, req:progression/fr-008#*

#### FR-006: Access by nickname

`req:player-profile/fr-006#1`

Guests and players MUST be able to open the profile of an active player at an address with the nickname, whatever its upper and lower case. Everybody MUST get the same content. This includes the owner, whose editor is a separate page.

Needs: impl, test, test:player-profile/fr-006-case, req:player-identity/fr-005#*

#### FR-007: Neutral answer

`req:player-profile/fr-007#1`

For a nickname that nobody has, and for a player who is blocked or deleted, System MUST give the same answer: the status "not found" and one neutral page. It MUST apply from the first request after the block or the deletion, and end with the first request after the end of the block.

Needs: impl, test, test:player-profile/fr-007-block, req:player-identity/fr-019#*

#### FR-008: Statistics for each game

`req:player-profile/fr-008#1`

For each game with at least one settled paid session of the player, the profile MUST show the title of the game, the number of these sessions since the registration, the best score and the best performance. Abandoned sessions count when they are settled. Refunded sessions and demo sessions MUST NOT count. A game that is no longer offered stays in the list, without a link to play. The game with the most sessions comes first, and equal numbers are ordered by title.

Needs: impl, test, test:player-profile/fr-008-zero, test:player-profile/fr-008-retired

#### FR-009: Each session counts once

`req:player-profile/fr-009#1`

A settled session MUST be in the statistics at most 10 seconds after its settlement, and exactly once, however often and in whatever order settlements are reported.

Needs: impl, test, test:player-profile/fr-009-twice, req:game-sessions/fr-019#*

#### FR-010: Rebuilding the statistics

`req:player-profile/fr-010#1`

An operator MUST be able to rebuild the statistics of one player or of all players from the stored sessions. The result MUST be equal to the statistics that every settlement counted once would give, also when sessions are settled during the rebuild. Profiles MUST stay readable meanwhile.

Needs: impl, test, test:player-profile/fr-010-concurrent

#### FR-011: History of tournaments

`req:player-profile/fr-011#1`

The profile MUST list the last 50 finalized tournaments in which the player has a place, the newest first, with 10 on each page. Each entry has the name of the tournament, its games, the place, the number of ranked participants and the UTC day of its last instant. It MUST appear at most 10 seconds after the finalization. Prizes, entry fees and cancelled tournaments MUST NOT be shown.

Needs: impl, test, test:player-profile/fr-011-limit, test:player-profile/fr-011-unranked, test:player-profile/fr-011-midnight, req:tournaments/fr-009#*

#### FR-012: Achievements on the profile

`req:player-profile/fr-012#1`

The profile MUST show each achievement of which the player unlocked at least one tier, once, with its title and the highest unlocked tier. Achievements without a tier, their progress and the time of an unlock MUST NOT be shown.

Needs: impl, test, req:achievements/fr-019#*

#### FR-013: Editor of the appearance

`req:player-profile/fr-013#1`

The own profile MUST offer all owned items and the starter set, grouped by type, and MUST show each selection in a preview before it is saved. It MUST mark the stored and the selected item by more than colour, and name every item in text. It MUST be fully usable with a keyboard and at a width of 320 pixels. If saving fails, the selection MUST stay and the player MUST be able to try again.

Needs: impl, test, test:player-profile/fr-013-keyboard, test:player-profile/fr-013-mobile, test:player-profile/fr-013-failure

#### FR-014: Not for search engines

`req:player-profile/fr-014#1`

Every profile page MUST tell search engines not to index it, and no profile may be in the site map.

Needs: impl, test

#### FR-015: Partial failure

`req:player-profile/fr-015#1`

If the level, the statistics, the history, the achievements or a picture cannot be loaded, the profile MUST still show the nickname and all other parts. A failed part MUST say so and offer another try, and MUST NOT look like an empty one. A missing picture is replaced by a neutral one of the same size.

Needs: impl, test, test:player-profile/fr-015-loading, test:player-profile/fr-015-picture

#### FR-016: Export and deletion

`req:player-profile/fr-016#1`

The export of an account MUST contain the appearance, the statistics and the history of tournaments. The deletion of an account MUST remove all three together with the account. Neither a late report of a session or a tournament nor a rebuild may create them again.

Needs: impl, test, test:player-profile/fr-016-late, req:player-identity/fr-016#*, req:player-identity/fr-017#*

#### FR-017: Same appearance everywhere

`req:player-profile/fr-017#1`

Every other page that shows a player to others, such as a ranking, MUST show the nickname with the avatar and frame that are stored at the moment of the request, and link to the profile. A list of up to 100 players MUST need only one request for them.

Needs: impl, test

#### FR-018: Own profile for a guest

`req:player-profile/fr-018#1`

A guest who opens the own profile MUST see an explanation of what a profile offers, one way to sign in and one way to create an account. Both MUST lead back to the own profile. The page MUST NOT send the guest away by itself, and MUST NOT show an editor or data of a player.

Needs: impl, test

### Key Entities

- **Appearance**: the chosen avatar, frame and background of one player. Always complete.
- **Game statistics**: for one player and one game the number of settled paid sessions, the best score and the best performance. Derived from the sessions, which stay the truth.
- **Tournament history entry**: one finalized tournament with a place of one player: name, games, place, number of ranked participants, end.
- **Public profile**: the view that joins these with nickname, month of registration, level and achievements. It is not stored.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Nothing private

`req:player-profile/sc-001#1`

For a player whose private data all have recognizable values, neither the answer nor the page of the public profile contains any of these values, and every field in the answer is one of the fields of FR-004.

Needs: test

#### SC-002: Visible change

`req:player-profile/sc-002#1`

A visitor who loads the profile after the player got the confirmation of a new appearance sees the new appearance in 100 of 100 repetitions.

Needs: test

#### SC-003: Exact statistics

`req:player-profile/sc-003#1`

For 1000 generated sessions of 20 players, reported in random order and each up to three times, the statistics are equal to a direct count of the sessions, and equal again after a rebuild.

Needs: test

### Outcomes Checked by Hand

- **Clear at a glance**: five of five test persons can say after ten seconds which game the shown player plays most.

## Assumptions

- The nickname is generated, unique without regard to upper and lower case, and never changes, as player-identity defines.
- The shop provides the starter set with one default for each type, and tells which items a player owns. It is called for each choice of an appearance.
- The report of a finalized tournament names every ranked participant with their place, the number of ranked participants, the name, the games and the end.
- The report of a settled session names the player, the game, the score and the performance.
- The games compare scores so that a higher one is better. This holds for all three planned games.
- An account cannot be deleted while a paid session is open. The report of an earlier session can still arrive after the deletion.
- The time to load a profile is limited by the budgets of platform-quality and is no requirement here.
- There are no friends, followers, comments, messages, free texts or uploaded pictures. The owner did not ask for them, and they would need moderation.

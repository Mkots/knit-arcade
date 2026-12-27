# Feature Specification: Game Catalog

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: In implementation. Review by a person is open

**Not implemented yet**: FR-007, FR-012, FR-014, FR-015, FR-016, FR-017, FR-018, FR-019, FR-020, SC-003

**Input**: The brief of the owner: a catalog of games that administrators manage, and a page for each game with the game, a description, a
ranking and achievements, also for guests.

## Goal and Scope

Visitors find a game, understand it and start it. Administrators decide which games are offered, without a release of the platform.

**In this feature**: the definition of a game and of a category, their acceptance, the states of a game, the catalog with its filter, the page
of a game with its launch panel, and the change from the file with manifests to the catalog.

**Not in this feature**:

| Topic | Owner |
|---|---|
| Drafts, scheduled publication, permissions and audit of administrators | 023 content-management |
| The lobby around the catalog, the site map, rules for robots | 024 lobby-content |
| Frames, capabilities and messages of games | 001 engineering-foundation, 006 game-integration |
| Stakes, charges, results and refunds | 007 game-sessions |
| Balance and daily refill | 008 wallet |
| Achievements, rankings and tournaments themselves | 012, 016, 021 |
| Navigation, languages, theme and the look of loading, empty and error states | 025 app-shell |
| Budgets for the speed of pages | 028 platform-quality |

**Actors**: a guest, a player, an administrator who may publish games, and an operator who runs the platform.

## Clarifications

### Session 2026-12-27

- Q: Does the game run inside of its page, next to description and ranking? → A: The page has a launch panel. Starting opens the play page,
  which has the whole screen for the game, and leaving it returns to the page of the game. (decided by the design, delegated by the owner)
- Q: Which states does a game have outside of the CMS? → A: Published, hidden and retired. A draft stays in the CMS and never reaches the
  catalog. (decided by the design, delegated by the owner)
- Q: What does the page of a hidden or retired game show? → A: The title and that the game is not available, if the game was ever published.
  Otherwise the page does not exist, so that a planned game stays unknown. (decided by the design, delegated by the owner)
- Q: Are categories fixed? → A: Administrators manage them as definitions of their own. Each game has exactly one.
  (decided by the design, delegated by the owner)
- Q: Can a filter or an order be combined freely? → A: One filter by category and one order, the one of the administrators.
  (decided by the design, delegated by the owner)
- Q: What happens to the file with manifests? → A: It stays for local development and for the sandbox. Its other games can be imported once.
  (decided by the design, delegated by the owner)
- Q: When is the stake charged? → A: Not on the page of the game. The launch panel hands the choice to the play page, which asks for the session after the game
  reported that it is ready (006). (decided by the design, delegated by the owner)
- Q: May an open session go on if the operator no longer trusts the origin of its game? → A: No. The trust protects the player, so the frame is not opened again. The
  rules of 007 then end the session. (decided by the design, delegated by the owner)
- Q: Can visitors rate games? → A: No. The page has the ranking of the best scores, and no stars. (decided by the design, delegated by the
  owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Find a game (Priority: P1)

A visitor sees all games on offer, narrows them down to a category and opens one.

**Why this priority**: Without the catalog nobody reaches a game.

**Independent Test**: Accept definitions of three games in two categories, then open the catalog as a guest and use the filter.

**Acceptance Scenarios**:

1. **Given** three published games and one hidden game, **When** a guest opens the catalog, **Then** exactly the three published ones appear in the
   order of the administrators.
2. **Given** games in two categories, **When** the visitor chooses one, **Then** only its games are left, and the address can be shared.
3. **Given** no published game, **When** a visitor opens the catalog, **Then** it says that there are no games yet.

---

### User Story 2 - Understand and start a game (Priority: P1)

A visitor opens the page of a game, reads what it is about, and starts it as a demo or with a stake.

**Why this priority**: It is the way from interest to play, for guests as well as for players.

**Independent Test**: Open the page of a published game as a guest and as a player, and start it in each way that is offered.

**Acceptance Scenarios**:

1. **Given** a guest, **When** they open the page of a game, **Then** they can start the demo and are told what an account adds.
2. **Given** a player with 60 beads, **When** they open the launch panel, **Then** the stakes that they can pay can be chosen, and the others cannot.
3. **Given** a player with an open paid session in this game, **When** they open its page, **Then** they can return to the session and cannot
   start a second one.
4. **Given** the ranking cannot be read, **When** a visitor opens the page, **Then** only the ranking says so, and the game can be started.

---

### User Story 3 - Offer and withdraw a game (Priority: P1)

An administrator publishes a game, changes its description, hides it for a while, or retires it.

**Why this priority**: The catalog is only useful if it can be changed without a release.

**Independent Test**: Send definitions to the platform as the CMS does, and look at the catalog, the page of the game and the start of sessions.

**Acceptance Scenarios**:

1. **Given** a complete definition from a trusted origin, **When** it is published, **Then** the game appears without a release or a restart.
2. **Given** a definition with an unknown category and an origin that is not trusted, **When** it is published, **Then** it is refused with both reasons,
   and visitors still see the version before.
3. **Given** a player in a paid session, **When** the game is hidden, **Then** they finish the session, and nobody can start a new one.
4. **Given** a retired game, **When** somebody publishes it again, **Then** this is refused.

---

### User Story 4 - Come from a search engine (Priority: P2)

Somebody who does not know Knit Arcade finds the page of a game in a search engine and sees at once what it is.

**Why this priority**: Games are the content that people search for, but the arcade works without it.

**Independent Test**: Request the pages of a published and of a hidden game without running scripts, and inspect the answers.

**Acceptance Scenarios**:

1. **Given** a published game, **When** a robot requests its page, **Then** the answer contains title, description and a machine-readable description.
2. **Given** a hidden game, **When** a robot requests its page, **Then** the answer forbids indexing.

---

### User Story 5 - Move from the file to the catalog (Priority: P3)

An operator changes to the catalog without an interruption, and developers go on working with a file.

**Why this priority**: It happens once, but the sandbox and the check of production rely on what exists today.

**Independent Test**: Import a file with two games twice, then open one imported game and one that exists only in the file.

**Acceptance Scenarios**:

1. **Given** a file with a game, **When** the operator imports it twice, **Then** the catalog has it once, as a hidden game.
2. **Given** the sandbox is only in the file, **When** somebody opens its address, **Then** it connects as before, and it is not in the catalog.

### Edge Cases

- A definition has several faults: all of them are named, and nothing of it takes effect (FR-002).
- The origin of a published game is removed from the trusted ones: the game is treated as hidden from then on (FR-003).
- A second document in the CMS uses the identifier of an existing game: it is refused (FR-004).
- Version 7 arrives after version 8: it is refused, and version 8 stays (FR-005).
- A game is hidden between opening its page and pressing start: the start is refused, nothing is charged, and the play page says that the game is not
  available (FR-007).
- Hiding a game and starting a paid session happen at the same time: either the session was charged first and runs to its end, or it is refused
  without a charge (FR-007).
- A new version changes the address of the game or the version of its rules while somebody plays: the open session is not affected (FR-007). Only a lost trust in the origin ends this (FR-003).
- A category has no published game: it is not offered as a filter (FR-010).
- A visitor with reduced motion points at a card: its cover stands still (FR-009).
- Two games have the same position: the title decides, then the identifier (FR-009).
- The address names a category that does not exist: the whole catalog is shown (FR-010).
- A picture does not load: the title and the alternative text are still there (FR-011).
- A game was accepted as hidden and never published: its page answers like an unknown one (FR-012).
- A player has an open paid session in another game: the panel names that game and leads to it. A demo can still be started (FR-014).
- A player can pay none of the stakes: the panel leads to the daily refill, and the demo can be started (FR-014).
- Somebody presses start twice: the play page gets one choice, so at most one session is charged (FR-014).
- A game has no achievements, no scores and no tournament: the first two sections say so, and the one for tournaments is left out (FR-015).
- A tournament has ended and its result is not determined yet: it is not on the page of its game (FR-015).
- The ranking neither answers nor fails: its section gives up after a fixed time (FR-016).
- The backend is down and the platform has a copy of the catalog: the copy is shown, and only the demo can be started (FR-018).
- The backend is down, and there is no copy or it is older than 1 hour: the page says that it is unavailable for now, not that it does not exist (FR-018).
- A game is in the file and was published in the catalog: the catalog decides, also if it is hidden there now (FR-019).
- An imported game was never published: it still opens from the file, so that the change has no interruption (FR-019).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Definition of a game

`req:game-catalog/fr-001#1`

The platform MUST accept a game only with a complete definition, which consists of exactly these parts:

| Part | Rule |
|---|---|
| Identifier | 2 to 40 lower-case letters, digits and hyphens, starting with a letter |
| Title | 1 to 40 characters |
| Short description, description, explanation of the controls | 1 to 160, 1 to 4000 and 1 to 1000 characters of plain text |
| Category | One category that exists |
| Position | Integer from 0 to 9999 |
| Pictures | One cover in landscape and one in square format, and up to 5 pictures of the game, each with an alternative text of 1 to 200 characters or marked as decorative. All of them come from the media of the platform |
| Address | Encrypted, or on the local machine during development. Without credentials |
| Protocol versions | At least one that the platform supports |
| Capabilities | Only ones that the platform knows |
| Rules | The identifier of the rules on the Game Server and their accepted main version |
| Limits of results | The highest possible score, from 1 to 1 000 000, and the shortest duration of a completed session, from 0 to 900 seconds. The duration limits no other outcome |
| Ways of input | At least one of keyboard, mouse and touch |
| State | Published, hidden or retired |

Texts MUST exist in English and MAY exist in other languages.

Needs: impl, test

#### FR-002: Refusal of a definition

`req:game-catalog/fr-002#1`

If a definition breaks a rule, the platform MUST refuse all of it and MUST keep the accepted version in force. The answer MUST name every broken rule about the form of the
document with the part it concerns, or, if its form is right, every other broken rule.

Needs: impl, test, test:game-catalog/fr-002-several

#### FR-003: Trusted origins

`req:game-catalog/fr-003#1`

The platform MUST refuse to publish a game whose address is not on an origin that the operator trusts, or is on the origin of the platform. A published
game whose origin is no longer trusted MUST be treated as hidden, and its address MUST NOT be opened any more, also not for a session that is open. Administrators
MUST NOT be able to change the list of trusted origins.

Needs: impl, test, test:game-catalog/fr-003-removed

#### FR-004: Permanent identifier

`req:game-catalog/fr-004#1`

The identifier of a game MUST never change and never be used for another game, also after its retirement. A definition that comes from another document than
the accepted one with the same identifier MUST be refused, and so MUST a new identifier for an accepted document.

Needs: impl, test

#### FR-005: Order of versions

`req:game-catalog/fr-005#1`

The platform MUST refuse a definition whose version is lower than the accepted one, or equal to it with other content. An equal version with the same content
MUST get the first answer again and change nothing.

Needs: impl, test

#### FR-006: States of a game

`req:game-catalog/fr-006#1`

A published game MUST be able to become hidden or retired, and a hidden one published or retired. A retired game MUST NOT get another state. An accepted
change MUST take effect without a release and without a restart.

Needs: impl, test

#### FR-007: Withdrawal during play

`req:game-catalog/fr-007#1`

From the moment a game is hidden or retired, the platform MUST refuse to start a paid session of it, before anything is charged. It MUST NOT offer or open a new
demo of it later than 90 seconds after that moment, while the backend is available. A session that is already open MUST be able to continue to its regular end,
with the address and the rules it started with, also after a connection was lost.

Needs: impl, test, test:game-catalog/fr-007-race, test:game-catalog/fr-007-open

#### FR-008: Categories

`req:game-catalog/fr-008#1`

The platform MUST accept categories from administrators with a permanent identifier of 2 to 40 lower-case letters, digits and hyphens, a name of 1 to 40
characters in at least English, and a position from 0 to 9999. An accepted category MUST NOT be removable, only renamed and moved.

Needs: impl, test

#### FR-009: Catalog

`req:game-catalog/fr-009#1`

The catalog MUST show every visitor exactly the published games, each with its cover, title, short description and category, and with a link to its
page. The order MUST be the position, then the title, then the identifier. Without a published game it MUST say so. While a card is
pointed at or has the focus, its cover MUST have a small parallax movement inside of its frame, of at most 12 pixels, and MUST NOT move with reduced motion.

Needs: impl, test, test:game-catalog/fr-009-empty, test:game-catalog/fr-009-order, test:game-catalog/fr-009-motion, req:app-shell/fr-016#*, req:app-shell/fr-017#*

#### FR-010: Filter by category

`req:game-catalog/fr-010#1`

A visitor MUST be able to limit the catalog to one category and to remove this limit, also without scripts. The choice MUST be part of the address. Only
categories with a published game MUST be offered, in the order of position, then name. An unknown category in an address MUST show the whole catalog.

Needs: impl, test, test:game-catalog/fr-010-unknown, test:game-catalog/fr-010-scripts

#### FR-011: Page of a game

`req:game-catalog/fr-011#1`

Each published game MUST have a page with its title, description, category, pictures, explanation of the controls, ways of input and launch panel. Guests MUST
see it without signing in, and its texts MUST be readable without scripts and without its pictures.

Needs: impl, test

#### FR-012: Page of a game that is not offered

`req:game-catalog/fr-012#1`

The page of a hidden or retired game that was published before MUST show its title and that it is not available, without a way to start it. A player with an
open paid session in it MUST be able to return to the session from there. The page of a game that was never published MUST answer exactly like the page of an
unknown identifier.

Needs: impl, test, test:game-catalog/fr-012-unknown

#### FR-013: Launch panel for guests

`req:game-catalog/fr-013#1`

For a guest, the launch panel MUST offer the demo, MUST say that a demo has no rewards, no saved progress and no place in rankings, and MUST offer to sign in or
to register. After either, the visitor MUST be back on the page of this game.

Needs: impl, test, req:player-identity/fr-006#*

#### FR-014: Launch panel for players

`req:game-catalog/fr-014#1`

For a player, the launch panel MUST show the balance and all stakes, MUST only let stakes be chosen that the balance covers, and MUST hand over exactly one choice to the play page however often it is
confirmed. Nothing is charged before the play page asks for the session. Instead of the stakes it MUST offer the return to the open paid session if there is one, also in another
game. If the balance covers no stake, it MUST lead to the daily refill. The demo MUST always be offered. If the balance or the open session cannot be
read, the panel MUST say so and MUST NOT offer a stake. The page of a tournament MUST be able to use the panel for an attempt: the choice of a stake then carries this
tournament. On the page of a game it MUST NOT carry one. The panel MUST link to the past sessions of the player.

Needs: impl, test, test:game-catalog/fr-014-stakes, test:game-catalog/fr-014-refill, test:game-catalog/fr-014-open, test:game-catalog/fr-014-tournament, test:game-catalog/fr-014-history, req:game-integration/fr-003#*, req:game-sessions/fr-003#*, req:wallet/fr-010#*

#### FR-015: Ranking, achievements and tournaments

`req:game-catalog/fr-015#1`

The page of a published game MUST show the first 10 places of the ranking of the game in the current season, all achievements that belong to the game, and up to 3
running tournaments with this game, the one that ends first on top. For a player, achievements MUST show their own progress. Empty rankings and achievements
MUST say so, and without a running tournament that section MUST be left out. A tournament whose end has passed MUST NOT be
shown, also while its result is still being determined.

Needs: impl, test, test:game-catalog/fr-015-empty, test:game-catalog/fr-015-closing, req:leaderboards/fr-005#*, req:achievements/fr-014#*, req:achievements/fr-017#*, req:tournaments/fr-019#*

#### FR-016: Sections fail alone

`req:game-catalog/fr-016#1`

If the ranking, the achievements or the tournaments cannot be read or do not answer within 10 seconds, only that section MUST say so and offer to try again. The
rest of the page MUST neither wait for a section nor be affected by its failure.

Needs: impl, test, test:game-catalog/fr-016-loading

#### FR-017: Search engines

`req:game-catalog/fr-017#1`

The page of a published game MUST be indexable under exactly one canonical address, with its own title, its short description, a picture for previews and a
machine-readable description as a video game. That description MUST NOT contain a rating. The page of a game that is not offered, and a filtered catalog as an
address of its own, MUST NOT be indexed.

Needs: impl, test, test:game-catalog/fr-017-withdrawn, req:lobby-content/fr-018#*

#### FR-018: Backend unavailable

`req:game-catalog/fr-018#1`

While the backend does not answer, the catalog and the pages of games MUST show the last copy that the web application has read, if it is not older than 1 hour, MUST offer
the demo, and MUST say that playing with a stake is not possible at the moment. Without such a copy they MUST answer that they are temporarily unavailable and offer to
try again, and MUST NOT answer that the game does not exist.

Needs: impl, test, test:game-catalog/fr-018-expired

#### FR-019: Games from a file

`req:game-catalog/fr-019#1`

An operator MUST still be able to register a game with a file. A game that is only in the file MUST open under its address as before, and MUST NOT appear in the
catalog, be indexed or be played with a stake. If a game with this identifier was ever published in the catalog, the file MUST have no effect on it, whatever its state is now.

Needs: impl, test, test:game-catalog/fr-019-hidden

#### FR-020: Import of the file

`req:game-catalog/fr-020#1`

An operator MUST be able to import games that they name from the file into the catalog. An imported game MUST be hidden, MUST keep its identifier, title,
address, protocol versions and capabilities, and MUST only be published by a complete definition, which then takes its place. Repeating the import MUST change
nothing, and a game that the catalog already has MUST NOT be changed.

Needs: impl, test

### Key Entities

- **Game**: One entry of the catalog, with a permanent identifier, the accepted definition and its version, its state, and the instant of its first
  publication.
- **Definition of a game**: What an administrator publishes in the CMS about a game. The platform has the last accepted version.
- **Category**: A group of games with a name and a position. A game belongs to exactly one.
- **Launch panel**: The part of the page of a game where a visitor chooses between a demo and a stake.
- **Play page**: The page that shows the running game. The launch panel leads to it, and it belongs to 006.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Changes arrive quickly

`req:game-catalog/sc-001#1`

An accepted change of a game or a category is visible in the catalog and on the page of the game for every visitor who loads them 90 seconds later, while the backend is available.

Needs: test

#### SC-002: Accessible pages

`req:game-catalog/sc-002#1`

An automated accessibility check finds no violation of WCAG 2.2 level A or AA in the catalog and on the page of a game, in the light and the dark theme. At
a width of 320 pixels neither of them scrolls sideways.

Needs: test, test:game-catalog/sc-002-narrow

#### SC-003: Short way to a game

`req:game-catalog/sc-003#1`

A guest gets from the catalog to the start of a demo by activating at most two controls, with a pointer and with the keyboard alone.

Needs: test

### Outcomes Checked by Hand

- **Understandable pages**: a person who has never seen a game can say after reading its page what its aim is and how it is controlled.
- **Search results**: a public validator for structured data finds no error in the machine-readable description of a published game.

## Assumptions

- There are at most 100 games and 20 categories, so the catalog needs neither pages nor a text search.
- The CMS sends definitions and shows the answer (023). Until it exists, definitions can be sent in the same form without it.
- The platform cannot know whether the Game Server has the rules that a definition names. If they are missing, a paid session does not start and is refunded by
  the rules of 007. Administrators check a new game with its standalone demo before they publish it.
- Hiding or retiring a game does not end a tournament. What happens to tournaments with such a game belongs to 021.
- The limits of results are used by 007 to refuse impossible results. They are no part of the economy and change no payout.
- The sandbox is an aid for tests and the check of production. It is never a game of the catalog.
- The lobby shows the same catalog as its own page. The place of the catalog in the lobby belongs to 024.

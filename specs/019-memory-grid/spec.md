# Feature Specification: Memory Grid

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: In implementation

**Not implemented yet**: FR-010, FR-011, FR-012, FR-013, FR-014, FR-015, FR-016, FR-017, FR-018, FR-019, FR-020, SC-001, SC-003

**Input**: The brief of the owner: a memory puzzle built with TypeScript and the DOM, as one of three original games. It is playable with mouse,
keyboard and touch, its rules run on the server, and it also runs alone in demo mode.

## Goal and Scope

Memory Grid is a quiet game for a few minutes: 16 cards lie face down, and the player finds the 8 pairs with as few mismatches as possible.
It is also the game of the platform that works completely with a screen reader.

**In scope**: the rules, the score and the result of this game, its board, texts and controls, its use of purchases, progress and preferences,
and its demo without the platform.

**Out of scope**, with the feature that owns it:

| Subject | Feature |
|---|---|
| Methods and events between a game and its page, confirmation of purchases, limits for messages | game-integration |
| Stake, payout, price, number and time window of continues, extra attempts, lost connections, refunds, history of sessions | game-sessions |
| Running the rules, order of commands, reconnecting, the host of the standalone demo | game-server |
| Quests and achievements themselves | daily-quests, achievements |
| Description, ranking and place of the game on the platform | game-catalog, leaderboards |
| Adding results in a tournament | tournaments |
| Load, simulation of the economy, budgets for loading | platform-quality |

There are no levels of difficulty, no other sizes of the board, no hints, no mode for two players and no saved game.

### Actors

- **Guest**: plays a demo session, without value and progress.
- **Player**: plays paid sessions, and may buy a continue or an extra attempt.
- **Developer of the game**: runs it alone, while the platform is off.

### Words of this game

| Word | Meaning |
|---|---|
| **Motif** | The picture on the face of a card. Each motif is on two cards |
| **Open card** | A card whose motif is visible, but whose pair is not found |
| **Found card** | A card of a found pair. Its motif stays visible |
| **Mismatch** | Two cards opened one after the other that have different motifs |
| **Allowance** | The number of mismatches that ends the attempt. It starts at 10 |
| **Play time** | The time in which the player can open cards. It stands still during an interruption and while a continue is offered |

### Functions of the SDK

| Function | Used for | Path |
|---|---|---|
| Play | Opening a card, leaving, showing the state and the end | Game → SDK → page → Game Server → module of this game, and the visible state back the same way |
| Purchase of a continue | Going on after the last allowed mismatch | Game → SDK → page, confirmation there → Platform API charges → page → Game Server → module adds the allowance |
| Purchase of an extra attempt | A new paid attempt after the end | Game → SDK → page, confirmation there → Platform API creates and charges a session → page → Game Server → module deals new cards |
| Another demo attempt | A new attempt after the end of a demo, free | Game reports again that it is ready → SDK → page → Game Server → module deals new cards |
| Progress | Quests and achievements beside the board | Game → SDK → page → Platform API. The module takes no part |
| Preferences | Language, theme, sound, reduced motion | Page → SDK → game. Neither the Game Server nor the Platform API takes part |
| Storage | Not used. Dungeon Run shows it | |

## Clarifications

### Session 2026-12-27

- Q: How long do two different cards stay visible? → A: Until the player opens another card. No timer hides them, so nobody has to read quickly (decided by the design, delegated by the owner).
- Q: What happens when the player selects a card that is open already? → A: Nothing. A double tap therefore neither costs a mismatch nor hides the cards (decided by the design, delegated by the owner).
- Q: Does the time run while the game is interrupted or a continue is offered? → A: No. Only play time counts (decided by the design, delegated by the owner).
- Q: Can a player continue after the time ran out? → A: No. A continue adds mismatches and no time (decided by the design, delegated by the owner).
- Q: Can a continue bring back the bonus for remaining mismatches? → A: No. After a continue the score is at most 400, and the offer says so (decided by the design, delegated by the owner).
- Q: Are the remaining cards shown at the end? → A: No. A motif that the player did not open never leaves the server (decided by the design, delegated by the owner).
- Q: Is there more time for players with assistive technology? → A: No, because results are compared in rankings and tournaments. Instead nothing else depends on speed, and the remaining time is announced (decided by the design, delegated by the owner).
- Q: Is a continue offered in a demo session? → A: No, as game-server decides for all games. Each defeat of a demo is final, and another demo attempt is free (decided by the design, delegated by the owner).
- Q: What happens when the last cards are found after time or allowance ended? → A: Nothing more is opened. The first event that the server handles decides (decided by the design, delegated by the owner).
- Q: Which motifs exist? → A: Eight fixed ones: ball of yarn, button, needle, thimble, scissors, mitten, hat, sheep (decided by the design, delegated by the owner).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Find all pairs (Priority: P1)

A guest or a player opens cards two at a time, remembers them, finds all pairs and sees a score that is easy to explain.

**Why this priority**: It is the game. Everything else needs it.

**Independent Test**: Play the game alone with a known order of the cards, find all pairs with three mismatches, and compare the score with 820.

**Acceptance Scenarios**:

1. **Given** a new attempt, **When** it starts, **Then** 16 cards lie face down, and 10 mismatches and 180 seconds are left.
2. **Given** one open card, **When** the player opens the card with the same motif, **Then** both are found and the score rises by 50.
3. **Given** one open card, **When** the player opens a card with another motif, **Then** both stay visible, and one mismatch less is left.
4. **Given** two different open cards, **When** the player opens a third one, **Then** the two are face down again and the third one is open.
5. **Given** 7 found pairs and 3 mismatches, **When** the player finds the last pair, **Then** the attempt is completed with a score of 820.

---

### User Story 2 - Lose fairly (Priority: P1)

An attempt ends by the tenth mismatch or by the time, and what the player found still counts.

**Why this priority**: Without an end there is no result, and a result that cannot be trusted has no value.

**Independent Test**: Make ten mismatches in one attempt, let the time run out in another one, and compare both results.

**Acceptance Scenarios**:

1. **Given** 9 mismatches and 5 found pairs, **When** the player makes another mismatch, **Then** the attempt is defeated with a score of 250.
2. **Given** 5 found pairs, **When** 180 seconds of play time are over, **Then** the attempt ends with a score of 250, and no continue is offered.
3. **Given** a changed game client, **When** it claims a found pair or a score, **Then** the result does not change.

---

### User Story 3 - Play without a mouse or without seeing the board (Priority: P1)

A player uses only the keyboard, a screen reader or a small phone, and plays the same game with the same rules.

**Why this priority**: The constitution demands it, and the platform needs one game that everybody can play.

**Independent Test**: Play a whole attempt with the keyboard only, and compare each announcement with what is visible.

**Acceptance Scenarios**:

1. **Given** the focus on a card, **When** the player presses an arrow key, **Then** the focus moves to the next card in that direction.
2. **Given** a screen reader, **When** the player opens a card, **Then** its position and the name of its motif are announced.
3. **Given** a frame of 320 by 480 pixels, **When** an attempt runs, **Then** the whole board and the status are visible without scrolling.

---

### User Story 4 - Play a demo, on the platform or alone (Priority: P1)

A guest plays the game on the platform without an account. A developer starts the same game with one command, while no part of the platform runs.

**Why this priority**: Each game has to be playable on its own, and a demo needs neither accounts nor value, so it is the first complete use of the game.

**Independent Test**: Stop the platform, start the game alone, complete an attempt and start another one.

**Acceptance Scenarios**:

1. **Given** a stopped platform, **When** the developer starts the game alone, **Then** a whole attempt can be played.
2. **Given** a finished demo attempt, **When** the player asks for another one, **Then** a new board is dealt, and nothing is bought.
3. **Given** a guest on the platform, **When** they open the game as a demo, **Then** they play by the same rules, and a defeat offers nothing to buy.
4. **Given** a running attempt, **When** the connection is lost, **Then** the game says so and accepts no selection.

---

### User Story 5 - Go on after a defeat (Priority: P2)

A player who made too many mismatches buys a continue, or starts an extra attempt, and knows before what can still be reached.

**Why this priority**: It is part of the economy, and the game is complete without it.

**Independent Test**: Make ten mismatches in a paid session, confirm the continue, and find the remaining pairs.

**Acceptance Scenarios**:

1. **Given** a defeat by mismatches in a paid session, **When** a continue is offered, **Then** the game shows the current score and that at most 400 can be reached.
2. **Given** a confirmed continue, **When** the attempt goes on, **Then** 3 more mismatches are allowed, and the found pairs and the remaining time are as before.
3. **Given** a finished paid attempt, **When** the player asks for an extra attempt and confirms it, **Then** a new board is dealt.
4. **Given** a declined purchase, **When** the answer arrives, **Then** the game says why, and the result stays visible.

---

### User Story 6 - See progress and own preferences in the game (Priority: P3)

A player sees quests and achievements beside the board, and the game has the language, the theme, the sound and the motion of the platform.

**Why this priority**: It connects the game with the platform, but does not change it.

**Independent Test**: Change the theme and the sound during an attempt, and complete a quest with its result.

**Acceptance Scenarios**:

1. **Given** a player with three quests, **When** the game is open, **Then** it lists them with their progress.
2. **Given** a running attempt, **When** the player changes the theme on the platform, **Then** the game changes it at once, and the attempt goes on.
3. **Given** a guest, **When** the game is open, **Then** it says that progress needs an account.

---

### Edge Cases

- The same card is selected twice, for example by a double tap: the second selection changes nothing (FR-003).
- One of two different open cards is selected: nothing changes, and both stay visible (FR-003).
- A card outside of the board is asked for, or a message has no card: nothing changes (FR-003).
- A card is selected during an interruption, during the offer or after the end: nothing changes (FR-003).
- Three cards are selected before the first answer arrives: they count in the order in which the player selected them (FR-002).
- The tenth mismatch happens with 6 found pairs: the attempt is defeated with 300. With 7 found pairs only one pair is left, so there is no mismatch any more (FR-005, FR-008).
- The last pair is found after 9 mismatches: completed with 460 (FR-008).
- The last pair is found after a continue: completed with 400, without a bonus (FR-007, FR-008).
- The allowance of a continue is used up as well: the attempt is defeated again, and the next continue is offered if game-sessions allows one (FR-005, FR-007).
- The last pair is opened at exactly 180 seconds: too late, the attempt is defeated (FR-006).
- The time runs out while one card is open: that card is worth nothing (FR-006, FR-008).
- The card for the tenth mismatch is selected when 180 seconds are over: it stays closed, and no continue is offered (FR-006).
- The offer expires, or the player declines it: the attempt stays defeated with its score (FR-009, FR-012).
- The player leaves with 3 found pairs: the attempt is abandoned with 150 (FR-009).
- The connection is lost: the board stays visible but closed for input, and the play time stands still (FR-006, FR-020).
- The connection of a demo is lost: the attempt is over, and the game offers a new one (FR-020).
- The time limit of the whole session is reached: the attempt is abandoned with its score, as game-server decides (FR-009).
- The connection comes back: the board shows exactly the state of the server, also if a selection got lost (FR-010, FR-020).
- The game is opened without a page of the platform around it: it says so and shows no board (FR-020).
- The first state has not arrived yet: the game says that it is loading, and shows no cards (FR-010).
- There is no quest and no achievement for this game: the area says so (FR-014).
- The progress cannot be loaded: only this area shows an error, and the attempt goes on (FR-014).
- The page sends a language that the game does not have: English is used (FR-015).
- Sound cannot be played on the device: the game goes on, because each sound has a visible and an announced counterpart (FR-015, FR-017).
- The page is enlarged to 200 percent: everything stays usable, and scrolling in one direction is enough (FR-011).
- Colours cannot be told apart: each motif has its own shape and name (FR-018).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Dealing the cards

`req:memory-grid/fr-001#1`

An attempt MUST start with 16 cards face down in 4 rows and 4 columns, with 8 motifs on two cards each. Their order MUST be drawn for each attempt, with every order equally likely, and MUST NOT change during the attempt.

Needs: impl, test, req:game-server/fr-003#*

#### FR-002: Opening two cards

`req:memory-grid/fr-002#1`

A player MUST be able to open one face-down card at a time. If the second card of a turn has the same motif as the first one, both MUST stay visible as found. If not, it MUST count as one mismatch, and both MUST stay visible until the player opens another card, which turns them face down and begins the next turn.

Needs: impl, test, test:memory-grid/fr-002-burst

#### FR-003: Selections without effect

`req:memory-grid/fr-003#1`

Selecting an open or a found card or a card that does not exist, and any selection during an interruption, during the offer of a continue or after the end, MUST change neither the cards nor the number of mismatches nor the score.

Needs: impl, test, test:memory-grid/fr-003-double, test:memory-grid/fr-003-unknown

#### FR-004: Secret cards

`req:memory-grid/fr-004#1`

The server MUST NOT send the motif of a face-down card, nor a value from which the order of the cards can be calculated, such as the start value of the random numbers. This MUST also hold for cards that were open before, and after the end of the attempt.

Needs: impl, test, req:game-server/fr-002#*

#### FR-005: Limit of mismatches

`req:memory-grid/fr-005#1`

The attempt MUST end in a defeat with the mismatch that uses up the allowance. The allowance MUST be 10 at the start. This defeat MUST allow a continue.

Needs: impl, test

#### FR-006: Limit of time

`req:memory-grid/fr-006#1`

The attempt MUST end in a defeat within 1 second after 180 seconds of play time, and this defeat MUST NOT allow a continue. A card selected at 180 seconds or later MUST NOT be opened. Play time MUST NOT pass during an interruption or while a continue is offered.

Needs: impl, test, test:memory-grid/fr-006-late, req:game-server/fr-010#*

#### FR-007: Effect of a continue

`req:memory-grid/fr-007#1`

Each continue MUST raise the allowance by 3. Cards, found pairs, the number of mismatches and the remaining play time MUST stay as they were at the defeat.

Needs: impl, test, test:memory-grid/fr-007-twice, req:game-server/fr-013#*

#### FR-008: Score

`req:memory-grid/fr-008#1`

The score MUST be 50 for each found pair. When all 8 pairs are found, 60 for each mismatch below 10 MUST be added, so that the score is at most 1000. An allowance from a continue MUST NOT add to this bonus.

Needs: impl, test, test:memory-grid/fr-008-continue

#### FR-009: Result

`req:memory-grid/fr-009#1`

An attempt MUST have exactly one result: completed when all pairs are found, defeated after a defeat without a further continue, or abandoned when it stops for any other reason, such as leaving or a connection that does not come back in time. The performance MUST be equal to the score for each of them. The result MUST also name the found pairs, the mismatches and the play time.

Needs: impl, test, test:memory-grid/fr-009-left, test:memory-grid/fr-009-offer, req:game-server/fr-014#*

#### FR-010: Client without rules

`req:memory-grid/fr-010#1`

The game client MUST only send which card the player selected, that the player leaves, that it is ready for an attempt, and requests for purchases. It MUST show cards, mismatches, score and end only as the server reported them, and MUST replace its whole board with each state that it receives. Before the first state it MUST say that it is loading, and MUST NOT show cards.

Needs: impl, test, test:memory-grid/fr-010-loading, req:game-integration/fr-005#*

#### FR-011: Board and status in one view

`req:memory-grid/fr-011#1`

In a frame of 320 by 480 pixels or larger, the whole board, the found pairs, the mismatches that are left, the remaining time and the score MUST be visible together without scrolling. Each card MUST be at least 56 by 56 pixels, and MUST open with one tap or click.

Needs: impl, test

#### FR-012: Offer to continue

`req:memory-grid/fr-012#1`

While a continue is offered, the game MUST show the current score, the effect of 3 more mismatches, the highest score of 400 that can still be reached, and the time left for the decision. It MUST have one control for asking the platform for the continue and one for ending the attempt.

Needs: impl, test, req:game-integration/fr-012#*

#### FR-013: End and extra attempt

`req:memory-grid/fr-013#1`

After the end, the game MUST show the outcome and the score with its parts for pairs and for remaining mismatches, and a control for another attempt. After a paid session this control MUST ask the platform for an extra attempt, and after a demo session for another demo without a purchase. If the platform declines, the game MUST say why, and MUST keep the result visible.

Needs: impl, test, test:memory-grid/fr-013-declined, test:memory-grid/fr-013-demo, req:game-integration/fr-013#*, req:game-integration/fr-018#*

#### FR-014: Progress beside the game

`req:memory-grid/fr-014#1`

The game MUST list the quests and achievements that the platform reports, with their progress, and MUST update them when the platform reports a change. Without an account it MUST say that progress needs one, and with an empty list that there is nothing for this game today. If the list cannot be loaded, it MUST offer another try, and the attempt MUST go on.

Needs: impl, test, test:memory-grid/fr-014-empty, test:memory-grid/fr-014-guest, test:memory-grid/fr-014-failed, req:game-integration/fr-016#*

#### FR-015: Preferences

`req:memory-grid/fr-015#1`

The game MUST use the language, the theme, the sound setting and the setting for reduced motion of the platform from the start, and MUST apply each change within 1 second without changing the attempt. A language without texts MUST fall back to English. With reduced motion, cards MUST change without movement.

Needs: impl, test, test:memory-grid/fr-015-language, req:game-integration/fr-017#*

#### FR-016: Keyboard

`req:memory-grid/fr-016#1`

The whole game MUST be usable with the keyboard alone. The board MUST be one stop of the Tab key. In it, the arrow keys MUST move a visible focus by one card and stop at the edge, and Enter and Space MUST open the focused card. The focus MUST stay on its card when cards change.

Needs: impl, test

#### FR-017: Screen reader

`req:memory-grid/fr-017#1`

Each card MUST have a name with its row, its column and its state, and with its motif only while it is visible. The game MUST announce each opened motif, each pair and each mismatch with the numbers that are left, the remaining time at 60, 30 and 10 seconds, each interruption, the offer of a continue and the result.

Needs: impl, test

#### FR-018: Motifs

`req:memory-grid/fr-018#1`

The eight motifs MUST be a ball of yarn, a button, a needle, a thimble, scissors, a mitten, a hat and a sheep. Each MUST have its own outline and an English name, so that no two of them differ only by colour, in the light and in the dark theme.

Needs: impl, test

#### FR-019: Game alone

`req:memory-grid/fr-019#1`

One command MUST start the game with its own server, and a whole attempt MUST be playable while no other part of the platform runs. The rules MUST be the same as on the platform.

Needs: impl, test, req:game-server/fr-019#*

#### FR-020: Interruptions

`req:memory-grid/fr-020#1`

While the attempt is interrupted, the game MUST say so, keep the last board visible and accept no selection. When it goes on, the game MUST show the state of the server. If a demo session is lost, the game MUST say that it is over and offer a new one. If the game cannot connect to a page of the platform, it MUST say so in words for players, and MUST NOT show a board.

Needs: impl, test, test:memory-grid/fr-020-demo, test:memory-grid/fr-020-alone, req:game-integration/fr-007#*

### Key Entities

- **Attempt**: one game session of Memory Grid. It has the order of the cards, the found pairs, the open cards, the mismatches, the allowance, the play time and at most one result. It only exists in the Game Server.
- **Card**: a position from row 1, column 1 to row 4, column 4, a motif and one of the states face down, open and found.
- **Visible state**: what the client may know: the state of each card, the motifs of visible cards, the found pairs, the mismatches, the allowance, the remaining play time and the score.
- **Result**: the outcome, the score, the performance, the found pairs, the mismatches and the play time. The history of results belongs to game-sessions.

### Assets needed

All are original and do not exist yet: eight drawings of the motifs, one back of the cards, and short sounds for opening, a pair, a mismatch, the
last 10 seconds, a completed and a lost attempt. There is no music. Each drawing works in both themes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Whole attempt without a mouse

`req:memory-grid/sc-001#1`

An attempt from the start to the shown result is completed with the keyboard only, on the desktop and at a width of 320 pixels.

Needs: test

#### SC-002: Every attempt ends correctly

`req:memory-grid/sc-002#1`

In 1000 generated attempts with valid, repeated and invalid selections, interruptions, continues and leaving, every attempt has exactly one result, every score is a whole number from 0 to 1000 that follows from the found pairs and the mismatches, and no message contains the motif of a face-down card.

Needs: test

#### SC-003: No barrier found by a check

`req:memory-grid/sc-003#1`

An automatic check for accessibility reports no violation of WCAG 2.2, level AA, on the start, a running attempt, an interruption, the offer of a continue and the result, each in the light and in the dark theme.

Needs: test

### Outcomes Checked by Hand

- **Screen reader**: a person who only listens finds at least one pair and can say how many mismatches are left, with VoiceOver on a phone and on the desktop.
- **Balance**: the median performance of real sessions of regular players is between 400 and 600. The target of about 500 is a hypothesis, which platform-quality checks first with simulated players.
- **First attempt**: four of five new players find a pair without reading a help text.

## Assumptions

- Game-integration has methods for playing, purchases, progress and preferences, and asks for each purchase outside of the frame. The game never learns a balance, a price or a nickname. The page shows the price.
- Game-sessions decides whether and how often a continue is offered, and game-server refuses it for a demo session.
- Game-server lets the module say whether a defeat allows a continue, gives it the play time without interruptions, and keeps the order of selections.
- Game-integration tells the game when a demo session was lost, so that it does not wait for a return.
- After a demo, the game starts another one by reporting that it is ready again. The page offers the same outside of the frame.
- A changed client can remember every card that was opened. The server cannot prevent it. It can only keep the other cards secret.
- The limit of time stays the same for everybody, because it is part of a compared result. This is the only part of the game that depends on speed.
- A continue is rarely worth its price in beads here, because it raises the score to at most 400. It is useful for quests, achievements and tournaments, and the offer names the limit.
- Current browsers are used, as for the rest of the platform.

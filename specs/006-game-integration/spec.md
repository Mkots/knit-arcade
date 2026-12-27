# Feature Specification: Game integration

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: In implementation

**Not implemented yet**: FR-001, FR-003, FR-004, FR-005, FR-007, FR-008, FR-009, FR-010, FR-011, FR-012, FR-013, FR-014, FR-015, FR-016, FR-017, FR-018, FR-019, FR-020, FR-021, SC-001, SC-002

**Input**: The brief of the owner: games are own builds on own origins in sandboxed frames with a versioned protocol, and their SDK offers
saving, the lifecycle, quests and achievements, buying an attempt, language, theme and sound.

## Goal and Scope

The [foundation](../001-engineering-foundation/spec.md) connects a game in a frame with the page of the platform, and offers one diagnostic request. This feature adds
what a real game needs: play a game session, sell a continue or an extra attempt, keep a saved game, show progress, and follow the preferences of the visitor.
The game gets these functions from the page and never talks to another part of the platform.

**In scope**: the functions between a game and the page, their rights and limits, the restrictions of the frame, the relay between the game and the
Game Server, the confirmation of purchases outside of the frame, and the behaviour of the page in demo mode.

**Out of scope**, with the owner of each:

| Subject | Owner |
|---|---|
| Handshake, envelope, trusted senders, negotiation of versions and capabilities, removal of the frame | 001 engineering-foundation |
| Which games exist, which capabilities a game may have, the choice between demo and stake | 005 game-catalog |
| Charge, prices, settlement, refund, the rules for continues and extra attempts | 007 game-sessions |
| Checks, conflicts and retention of saved games | 017 game-storage |
| Content of quests and achievements | 013 daily-quests, 012 achievements |
| Rules of games, order of commands, connection to the Game Server, standalone operation of a game | 022 game-server |
| Where the visitor changes language, theme, sound and motion | 025 app-shell |

## Actors

- **Player**, plays a paid session. **Guest**, plays in demo mode. **Visitor** means either of them.
- **Game client**: the code in the frame. It is not trusted.
- **Page**: the page of the platform that holds the frame.
- **Game Server**: decides the rules and the result.
- **Game developer**: builds a game with the SDK.

## Clarifications

### Session 2026-12-27

- Q: When is the stake charged, before the game loads or after it? → A: After the game reported that it is ready, so a game that does not load costs nothing (decided by the design, delegated by the owner)
- Q: Can a visitor change between demo mode and stakes in the same frame? → A: No. The mode belongs to the frame session, so a saved game of a player never mixes with that of a demo (decided by the design, delegated by the owner)
- Q: Does the game learn prices, the balance or the payout? → A: No. The page shows them outside of the frame (decided by the design, delegated by the owner)
- Q: A purchase needs a person, but a request fails after 5 seconds. What applies to it? → A: A limit of its own of 90 seconds. The confirmation closes before that (decided by the design, delegated by the owner)
- Q: Does a saved document of the greatest size fit into a message? → A: The limit of a message does not count the saved document, which has its own limit in the feature game-storage (decided by the design, delegated by the owner)
- Q: May a game end the session of a player without a question? → A: Yes, with its own control. A game could also lose on purpose, so a question would protect nothing (decided by the design, delegated by the owner)
- Q: How does a guest play again without leaving the frame? → A: The game reports once more that it is ready. A paid attempt always needs a purchase (decided by the design, delegated by the owner)
- Q: Can a link start a paid session? → A: No. The choice comes only from the launch panel, never from the address (decided by the design, delegated by the owner)
- Q: How is a game opened that is only in the local file and has no page in the catalog? → A: Its play page opens the demo directly, so that a game can be tried before it is in the catalog (decided by the design, delegated by the owner)
- Q: Who shows what a session was worth? → A: The page, outside of the frame, with the values of the feature game-sessions and the news of quests and achievements (decided by the design, delegated by the owner)
- Q: Who builds the parts of the result? → A: The features that own the values. The page puts them together and asks for the news in one rhythm, so that nothing is announced twice (decided by the design, delegated by the owner)
- Q: What may a game do after the visitor refused a purchase? → A: It cannot ask again for the same occasion. The page still offers another attempt by itself (decided by the design, delegated by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Play a session inside of the platform (Priority: P1)

A visitor starts a game, plays it in the frame and sees its result. The game sends what the visitor does and draws the state that it gets back.

**Why this priority**: Without it, no game can be played on the platform.

**Independent Test**: Open a small test game in the frame with a stand-in for the Game Server, send commands, and compare what each side received.

**Acceptance Scenarios**:

1. **Given** a visitor who chose a stake, **When** the game has not reported that it is ready, **Then** nothing is charged.
2. **Given** a ready game, **When** the session starts, **Then** the game is told so and gets the first state.
3. **Given** a running session, **When** the game sends a command, **Then** the Game Server gets it unchanged, and the game gets the next state unchanged.
4. **Given** a running session, **When** the Game Server ends it, **Then** the game gets outcome, score and performance, and the page shows the result outside of the frame.
5. **Given** a running session, **When** the connection to the Game Server is lost and returns, **Then** the game is told to pause and to go on.
6. **Given** a running session, **When** the game reloads inside of its frame, **Then** it gets the present state of the same session.

---

### User Story 2 - Buy a continue or an extra attempt (Priority: P1)

A player who was defeated goes on, or plays again, without leaving the game. They see the price in the platform and decide there.

**Why this priority**: It moves value, and a game that is not trusted asks for it.

**Independent Test**: Let a test game ask for both kinds, confirm, refuse and wait, and compare the requests to the platform with the answers to the game.

**Acceptance Scenarios**:

1. **Given** an offered continue, **When** the game asks for it and the player confirms, **Then** it is paid once and the same game session goes on.
2. **Given** a game that asks for a purchase, **When** the player does not confirm, **Then** nothing is charged and the game learns that it was refused.
3. **Given** an ended session, **When** the player confirms an extra attempt, **Then** a new session with the same game, stake and tournament starts in the same frame.
4. **Given** a balance that is too low, **When** the game asks for a purchase, **Then** the page shows what is missing and the game learns the reason.

---

### User Story 3 - Try a game without an account (Priority: P1)

A guest plays the same game without rewards, and nothing about it is kept.

**Why this priority**: The demo is how people get to know the games.

**Independent Test**: Play in demo mode, use every function of the SDK, and look at the requests that reached the platform.

**Acceptance Scenarios**:

1. **Given** demo mode, **When** the game saves and loads a document, **Then** it gets back what it saved, until the frame is closed.
2. **Given** demo mode, **When** the game asks for a purchase, **Then** it is refused with a reason, and the page offers to sign in.
3. **Given** demo mode, **When** the game asks for the progress, **Then** the lists are empty.

---

### User Story 4 - Keep a saved game (Priority: P2)

A player finds the saved game of an earlier visit again, on any device.

**Why this priority**: One of the first three games needs it. The others work without it.

**Independent Test**: Save with a test game, open it in another browser with the same account, and load.

**Acceptance Scenarios**:

1. **Given** a player who saved in one browser, **When** the same game loads in another one, **Then** it gets the same document.
2. **Given** a game that names another game in its message, **When** it loads, **Then** it still gets only its own document.

---

### User Story 5 - Feel at home in the platform (Priority: P2)

A game appears in the language and theme of the visitor, respects sound and motion settings, and shows quests and achievements that belong to it.

**Why this priority**: It joins independent games to one arcade, but a game is playable without it.

**Independent Test**: Change each setting while a test game is open, settle a session, and compare what the game was told.

**Acceptance Scenarios**:

1. **Given** a connected game, **When** the visitor turns the sound off, **Then** the game is told within 1 second.
2. **Given** a player with a quest for this game, **When** the game asks for the progress, **Then** it gets the quest with its progress and target.
3. **Given** a settled session that advanced the quest, **When** the progress changed, **Then** the game is told without asking.

### Edge Cases

- The game connects but never reports that it is ready: the page gives up after 60 seconds, and nothing was charged (FR-004).
- The game reports twice that it is ready: the second report starts nothing (FR-003).
- Somebody follows a link to the play page: nothing is charged, and they get to the page of the game (FR-003).
- The same with a game that is only registered in a file: the demo opens (FR-003).
- The page is loaded again while a session is open: the same session goes on (FR-003, FR-008).
- The start is refused, for example because the balance is too low: the page says why, and the game stays open without a session (FR-003).
- The game sends a command before the start, during a pause or after the end: it is refused with `not_playing` (FR-005).
- The game sends 31 commands within one second: the last one is refused, and the others arrive (FR-006).
- A message is one byte above the limit: it is refused, and the connection stays usable (FR-006).
- The visitor closes the page of a running paid session: the page asks first. If the browser is closed instead, the feature game-sessions decides what follows (FR-009).
- Another tab takes the session over: the earlier page closes its frame and says why (FR-008).
- The game asks for a purchase at the moment when the visitor taps quickly: the first taps confirm nothing (FR-011).
- The game asks for a second purchase while a confirmation is open: it is refused, and the open one stays (FR-011).
- The window of a continue ends while the confirmation is open: it closes, and nothing is charged (FR-012).
- The page is loaded again after a continue was paid and before it was applied: it is applied without another question or charge (FR-012).
- The player leaves while a continue is offered: the session ends as defeated, and nothing is charged (FR-009).
- The frame disappears while the focus is inside of it: the focus goes to the message that takes its place (FR-021).
- The platform does not confirm a charged start in time: the page tries again without another charge, and the game begins as a new one (FR-003).
- The Game Server is lost: the page waits for the refund and shows it (FR-007).
- The answer to a confirmed purchase is lost: the page repeats the same purchase, and it is paid once (FR-014).
- The tournament ended before the extra attempt was confirmed: it is refused, and no session outside of the tournament starts instead (FR-013).
- The game is told of an achievement text that has no translation: it gets the text in the fallback language (FR-016).
- The sign-in session ends while a game is open: saving is refused with `sign_in_required`, and the running game session goes on (FR-020).
- Saved games are unavailable: loading fails with `unavailable`, and the visitor can still play (FR-020).
- A game that was built before this feature connects: it works as before and gets only what it asked for (FR-002).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Restricted frame

`req:game-integration/fr-001#1`

The page MUST show a game in a frame that cannot navigate the page, open another window, show dialogs of the browser, start a download, or use the camera, the
microphone, the location, the clipboard or payment functions of the browser.

Needs: impl, test

#### FR-002: Functions by capability

`req:game-integration/fr-002#1`

The page MUST offer its functions in five groups, and MUST offer a group only to a game to which the capability of the same name was granted: `play` for the
lifecycle of game sessions, `purchases` for buying, `storage` for saved games, `progress` for quests and achievements, and `preferences` for settings of the
visitor. Requests of another group MUST be refused with `capability_denied`, and its events MUST NOT be sent. These functions MUST belong to protocol version 1, and a game
that asks for none of them MUST work as before.

Needs: impl, test, req:engineering-foundation/fr-014#*

#### FR-003: Start after the game is ready

`req:game-integration/fr-003#1`

The page MUST request the game session that the visitor chose only after the game reported that it is ready, so that a game that does not load is never
charged. It MUST request one session for each choice of the visitor, however often the game reports and however often the page is loaded again. Opening the address of the
page without a choice MUST NOT start or charge a paid session: for a game that the catalog offers, it MUST lead to the page of the game, and for a game that is only registered in a file, it MUST open the demo. If the start is refused, the page MUST show the reason outside of the frame.
If the Game Server could not begin a charged session because its start was not confirmed, the page MUST try to begin the same session again for 60 seconds, without another charge, and MUST tell the game about a new session and not about a continuation.

Needs: impl, test, test:game-integration/fr-003-repeat, test:game-integration/fr-003-link, test:game-integration/fr-003-file, test:game-integration/fr-003-loading, test:game-integration/fr-003-unconfirmed, req:game-sessions/fr-001#*, req:game-sessions/fr-002#*

#### FR-004: Time limit for becoming ready

`req:game-integration/fr-004#1`

If a connected game with the capability `play` does not report within 60 seconds that it is ready, the page MUST close it, tell the visitor that nothing was charged,
and offer to try again.

Needs: impl, test

#### FR-005: Relay of commands and states

`req:game-integration/fr-005#1`

While a game session is active, the page MUST pass each accepted command of the game to the Game Server and each state of the Game Server to the game, unchanged
and in the order of their arrival. At any other time it MUST refuse a command with `not_playing`. It MUST NOT accept a result, a score or a performance
from the game.

Needs: impl, test, test:game-integration/fr-005-refused, req:game-server/fr-007#*

#### FR-006: Limits for messages

`req:game-integration/fr-006#1`

The page MUST refuse a message of a game above 64 KB with `message_too_large`, where the document of a save is not counted. The same MUST apply to a command that is
larger than the Game Server accepts. The page MUST refuse a command above 30 commands within
one second with `rate_limited`. A refused message MUST have no effect, and the connection MUST stay usable. 1 KB is 1024 bytes.

Needs: impl, test, test:game-integration/fr-006-size

#### FR-007: Lifecycle of a game session

`req:game-integration/fr-007#1`

The page MUST tell the game when a session started, with its mode and whether it is a continuation after a reload, when it is paused and until when, when it goes on, when a continue is offered, with the
time and the number of continues that remain, and when it ended, with outcome, score and performance. After the end, the page MUST show the result, and for a paid session its worth or its refund, outside of the frame. It MUST wait at least 90 seconds for this value, and then say that it will be in the history.

Needs: impl, test, test:game-integration/fr-007-result, test:game-integration/fr-007-refund, req:game-sessions/fr-020#*

#### FR-008: Reload and takeover

`req:game-integration/fr-008#1`

A game that reloads in its frame and reports again that it is ready MUST get the present state of the running session, and MUST NOT start another one. If another
page takes over the session, the earlier page MUST close its frame and say so.

Needs: impl, test, test:game-integration/fr-008-takeover, req:game-server/fr-012#*

#### FR-009: Leaving a game

`req:game-integration/fr-009#1`

The game MUST be able to end its session by a request while the session is active, is paused, or waits for the decision about a continue, which this request declines. The page MUST offer a control outside of the frame that closes the game. While a
paid session is running, this control MUST first ask the player and say that the session ends with its present score.

Needs: impl, test, test:game-integration/fr-009-offer

#### FR-010: Confirmation of purchases

`req:game-integration/fr-010#1`

A request of a game to buy something MUST NOT charge anything by itself. The page MUST show a confirmation outside of the frame with the name of the
purchase, its price in beads and the balance of the player, and MUST only buy after the player confirmed it there.

Needs: impl, test, test:game-integration/fr-010-browser

#### FR-011: Protection against unwanted purchases

`req:game-integration/fr-011#1`

The page MUST show at most one confirmation at a time, and MUST refuse a further request with `purchase_in_progress`. While it is shown, the frame MUST NOT receive
input. The confirmation MUST ignore every input in its first 500 milliseconds and MUST start with the focus on refusing. After
the player refused, the page MUST answer further requests for the same offered continue or the same ended session with `cancelled`, without a confirmation.

Needs: impl, test, test:game-integration/fr-011-second

#### FR-012: Buying a continue

`req:game-integration/fr-012#1`

The page MUST let a player buy a continue only while the Game Server offers one, and MUST let the same game session go on after it was paid. When the time of the
offer ends, an open confirmation MUST close without a charge. A continue that was paid and not applied yet MUST be applied without another question or charge when the page is loaded again while the offer is open.

Needs: impl, test, test:game-integration/fr-012-expired, test:game-integration/fr-012-reload, req:game-sessions/fr-010#*

#### FR-013: Buying an extra attempt

`req:game-integration/fr-013#1`

After a paid session ended, the page MUST let the player buy an extra attempt from inside of the game, and MUST then start a new paid session with the same game, stake
and tournament in the same frame. If the same game, stake or tournament is not available any more, it MUST refuse and MUST NOT start another
kind of session. An unanswered confirmation MUST close after 60 seconds without a charge.

Needs: impl, test, test:game-integration/fr-013-refused, req:game-sessions/fr-012#*

#### FR-014: Answer to a purchase

`req:game-integration/fr-014#1`

The page MUST answer each request for a purchase within 90 seconds, either as completed, or as declined with exactly one of the reasons `cancelled`, `expired`,
`insufficient_balance`, `not_available`, `purchase_in_progress`, `sign_in_required` or `unavailable`. If the answer of the platform to a confirmed
purchase is lost, the page MUST repeat the same purchase in a way that charges it at most once.

Needs: impl, test, test:game-integration/fr-014-lost

#### FR-015: Access to the saved game

`req:game-integration/fr-015#1`

The page MUST load and save the document of a game for the signed-in player. It MUST take the game from the frame that asks and never from the content
of the message, and MUST pass on the refusals of the feature game-storage with their codes.

Needs: impl, test, test:game-integration/fr-015-conflict, req:game-storage/fr-003#*

#### FR-016: Quests and achievements for a game

`req:game-integration/fr-016#1`

The page MUST give a game on request the quests of today and the achievements that this game can advance, each with its text, progress, target and
whether it is completed, in the language of the visitor. After a settled session changed one of them, the page MUST tell the game within 10 seconds. The game MUST NOT be able
to change progress.

Needs: impl, test, req:daily-quests/fr-011#*, req:achievements/fr-014#*

#### FR-017: Preferences

`req:game-integration/fr-017#1`

The page MUST tell a game the language, the theme as light or dark, whether sound is on, and whether motion is reduced: once after each handshake, and within 1 second
after a change. The game MUST NOT be able to change them.

Needs: impl, test, req:app-shell/fr-020#*

#### FR-018: Demo mode

`req:game-integration/fr-018#1`

In demo mode the game MUST have the same functions, and the page MUST NOT send a request about the session, a saved document or a purchase to anything but the Game Server. Saved documents MUST only
be kept until the frame is closed, the lists of quests and achievements MUST be empty, and purchases MUST be declined with `sign_in_required`. No continue is offered: a defeat ends the demo. When the
game reports again after the end that it is ready, or the visitor asks for it outside of the frame, the page MUST start another demo session without a charge. The mode MUST NOT change while the frame is open.

Needs: impl, test, test:game-integration/fr-018-empty, req:game-server/fr-006#*

#### FR-019: What a game never gets

`req:game-integration/fr-019#1`

The page MUST NOT give a game a ticket, a credential, the identifier of the account or of the game session, the nickname, the email address, the
balance, a price or a payout. It MUST remove such data also when it is part of an answer that it passes on.

Needs: impl, test

#### FR-020: Independent failures

`req:game-integration/fr-020#1`

If saved games, progress or purchases are unavailable, or the sign-in session has ended, the page MUST answer the requests that need them with `unavailable` or `sign_in_required`.
The connection to the game and a running game session MUST go on.

Needs: impl, test, test:game-integration/fr-020-signed-out

#### FR-021: Focus between page and frame

`req:game-integration/fr-021#1`

The page MUST NOT move the focus into the frame by itself, except to give it back after a confirmation that took it from there. When a frame that holds the focus is closed, for whatever reason, the focus MUST go to the heading of the
message that takes its place. The page MUST NOT react to a key that is pressed inside of the game.

Needs: impl, test, test:game-integration/fr-021-closed

### Key Entities

- **Capability**: The right of a game to one group of functions. The catalog allows it, and the game asks for it.
- **Mode**: Paid or demo. It belongs to the frame session and never changes.
- **Command**: What the visitor did, in the words of the game. The page does not understand it.
- **State**: What the game may show, decided by the Game Server. The page does not understand it either.
- **Purchase request**: The wish of a game to sell a continue or an extra attempt. It has one answer and no value by itself.
- **Preferences**: Language, theme, sound and reduced motion of the visitor.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Fast relay

`req:game-integration/sc-001#1`

With 10 commands and 20 states in a second over 60 seconds, the page passes at least 95 percent of all messages on within 50 milliseconds.

Needs: test

#### SC-002: Accessible confirmation

`req:game-integration/sc-002#1`

A player can confirm and refuse a purchase with the keyboard alone and on a screen that is 320 pixels wide. An automated check finds no violation of WCAG 2.2 level A or AA
in the confirmation.

Needs: test

### Outcomes Checked by Hand

- **Complete use**: the three games of the platform together use every function of the five groups.
- **Independent release**: a game with these functions is released without a release of the platform.

## Assumptions

- The [foundation](../001-engineering-foundation/spec.md) lists in its FR-020 everything that a game gets. This feature adds states, saved documents, progress and preferences, so
  that requirement needs a new revision during the implementation. Until then this specification is ahead of it.
- The existing codes and time limits of the game protocol stay. Only a purchase has a longer limit.
- A game can ignore the preferences. The browser does not let the page mute a frame of another origin, so reviewing a game includes its sound switch.
- The limit of 64 KB is for messages of a game. The greatest size of a command and of a state belongs to the feature game-server.
- Prices, the number of continues and the time in which one is offered come from the feature game-sessions.
- The time limits of 60 seconds and 500 milliseconds and the limit of 10 seconds for progress are hypotheses. No measurement was made yet.

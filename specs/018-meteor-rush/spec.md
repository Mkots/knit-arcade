# Feature Specification: Meteor Rush

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Draft. Designed, not implemented. Review by a person is open

**Input**: The brief of the owner: an arcade game in which the player survives a meteor shower, playable with mouse, keyboard and touch, with its rules on the server and with its own demo mode.

## Goal and Scope

Meteor Rush is a short game of reaction. The player steers a ship at the bottom of the field, avoids falling meteors and collects stars. A run lasts at most
120 seconds of play. It is one of three games that together show everything a game can do on the platform.

**In scope**: the rules, the score and its conversion to performance, the controls, the presentation, and the use of the functions for games listed below.

**Out of scope**, with the feature that owns it:

| Subject | Owner |
|---|---|
| Stake, payout, price, number and time limit of continues, refunds | game-sessions |
| Methods and events between a game and the page, confirmation of purchases | game-integration |
| Running the rules, connections, reconnecting, standalone host | game-server |
| Title, description and pictures on the page of the game | game-catalog |
| Ranking of the best scores | leaderboards |
| Simulation of the economy and load tests, which use the reference players of this game | platform-quality |
| Saved games, display of quests and achievements inside a game | memory-grid and dungeon-run show them. Meteor Rush does not use them |

### Actors

- **Player**: plays paid sessions, may buy continues and extra attempts.
- **Guest**: plays the same game as a demo session.
- **Developer of the game**: runs and releases the game without the platform.

### Functions for games that Meteor Rush uses

The game asks for the capabilities `play`, `purchases` and `preferences`, and for no other.

| Function | When | Path |
|---|---|---|
| Report that the game is ready (`play.ready`) | Everything needed is loaded | Game client → page → Game Server creates the run → module gives the first state → page → game client |
| Steer (`play.command`) | The player presses, drags or releases | Game client → page → Game Server → module, which answers with later states |
| Show the run (`play.started`, `play.state`, `play.ended`) | During the run and at its end | Module → Game Server → page → game client. At the end of a paid session the Game Server also reports the result to the Platform API |
| Leave (`play.exit`) | The player leaves the run or declines a continue | Game client → page → Game Server ends the session with the present score. While a continue is offered, the outcome is a defeat |
| Interruption (`play.paused`, `play.resumed`) | The connection breaks and returns | Page → game client. The run stands still in the Game Server |
| Continue (`play.continue_offered`, `purchase.request` with `continue`) | After a defeat | Module reports the defeat → Game Server → page → game client asks → page confirms with the player → Platform API debits and gives a ticket → page → Game Server → module goes on |
| Extra attempt (`purchase.request` with `extra_attempt`) | After the end | Game client asks → page confirms → Platform API creates a new paid session → page → Game Server → module starts a new run in the same frame |
| Another demo (`play.ready` again) | After the end of a demo session | Game client → page → Game Server creates a new run. The Platform API takes no part |
| Preferences (`preferences.changed`) | At the start and after each change | Page → game client. Neither the Game Server nor the Platform API takes part |

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Survive the shower (Priority: P1)

A player steers the ship, avoids meteors, collects stars and gets a result.

**Why this priority**: It is the game. Everything else needs it.

**Independent Test**: Run the rules with a fixed seed and a fixed list of commands, without a platform, and compare lives, score and result.

**Acceptance Scenarios**:

1. **Given** a new run, **When** the player steers to the right edge, **Then** the ship moves there at its fixed speed and stops at the edge.
2. **Given** a ship with 3 lives, **When** a meteor touches it, **Then** 2 lives are left and the ship is protected for 1 second.
3. **Given** a ship below a star, **When** they touch, **Then** the score rises by 50.
4. **Given** 1 life, **When** a meteor touches an unprotected ship before the end of the run, **Then** the run stops with a defeat.
5. **Given** 119 seconds of play, 24 collected stars and at least 1 life, **When** the next second passes, **Then** the run is completed with a score of 2400 and a performance of 1000.

---

### User Story 2 - Play on any device (Priority: P1)

A player uses the keyboard, a mouse or a finger and gets the same game.

**Why this priority**: Visitors come with phones and with computers, and a game that needs one certain device excludes people.

**Independent Test**: Play one run in a browser with each kind of input, on a desktop and on a phone.

**Acceptance Scenarios**:

1. **Given** a running game on a desktop, **When** the player holds the left arrow key or A, **Then** the ship moves to the left until the key is released.
2. **Given** a running game on a phone, **When** the player drags a finger on the field, **Then** the ship follows its horizontal position and the page does not scroll.
3. **Given** a screen 320 pixels wide, **When** the game runs, **Then** the whole field, the lives, the time and the score are visible.

---

### User Story 3 - Go on after a defeat (Priority: P2)

A player of a paid session buys a continue after a defeat, or an extra attempt after the end.

**Why this priority**: It is what this game shows beyond playing. The game is complete without it.

**Independent Test**: Bring a run to a defeat, answer the offer with a stand-in for the platform, and compare the state before and after.

**Acceptance Scenarios**:

1. **Given** a defeat after 45 seconds with a score of 600, **When** the player buys a continue, **Then** the run goes on at 45 seconds with a score of 600, 1 life and no meteors on the field.
2. **Given** an open offer, **When** the player declines it, **Then** the run ends as defeated with its score.
3. **Given** a finished paid run, **When** the player buys an extra attempt, **Then** a new run starts in the same frame at 0 seconds with a score of 0.

---

### User Story 4 - Play without the platform (Priority: P2)

A guest plays a demo session, and a developer runs the game alone while the platform is off.

**Why this priority**: Each game has to be playable on its own, and guests decide after a demo whether they register.

**Independent Test**: Start the game with its standalone host while no part of the platform runs, and finish a run.

**Acceptance Scenarios**:

1. **Given** no running platform, **When** the developer starts the game alone, **Then** a complete run with a result is possible.
2. **Given** a demo session, **When** the run is lost, **Then** the result appears without any offer to buy something, and another demo run can start.

---

### User Story 5 - Play in a way that suits me (Priority: P3)

A player has the game in the chosen theme, with or without sound, and without unnecessary motion.

**Why this priority**: It makes the game part of the platform and usable for more people, but the game works without it.

**Independent Test**: Change each preference during a run and look at the game.

**Acceptance Scenarios**:

1. **Given** a running game with sound, **When** the player turns the sound off on the platform, **Then** the game is silent within 1 second and the run goes on.
2. **Given** reduced motion, **When** a meteor hits the ship, **Then** nothing shakes or flashes, and the lost life is still visible.

---

### Edge Cases

- The ship with 1 life touches a star and a meteor in the same step: the star counts first, then the hit, so the score of the defeat contains the star (FR-004, FR-005).
- The ship is between two meteors that touch it in the same step: one life is lost, and the protection covers the second one (FR-005).
- The last life is lost in the step in which the run reaches 120 seconds: the run is completed, and no continue is offered (FR-007).
- The protection ends while a meteor still touches the ship: the hit counts in the first step without protection (FR-005).
- A target outside of the field arrives: the ship goes to the nearest possible position (FR-001).
- A command has an unknown kind, no number, or a value that is not finite: it is refused, and the run is unchanged (FR-010).
- Two targets arrive within one step: the later one counts (FR-001).
- A command arrives after the end or while a continue is offered: it has no effect (FR-010).
- The player holds both direction keys: the key that was pressed last counts. After its release the other one counts again (FR-012).
- The window loses the focus while a key is held: the ship stops, and the run goes on (FR-012).
- The browser tab is hidden: the run goes on, because only a lost connection pauses it (FR-018).
- The connection returns after a pause: the game shows the present state and does not play back what was missed (FR-018).
- The server is busy and leaves out steps: the run becomes slower than the clock, but no meteor jumps, and the same steps still give the same result (FR-011).
- A continue is bought while stars are on the field: the stars stay, only meteors are removed (FR-009).
- The last life is lost with less than 10 seconds of play left: the run ends as defeated without an offer, because too little could be gained (FR-009).
- A second defeat follows right after the protection of a continue: whether another continue is offered is decided by the platform, not by the game (FR-014).
- The purchase is declined, fails, or the balance is too low: the game shows the offer or the result as before and never pretends that something was bought (FR-014).
- The player leaves before the first full second: the score is 0 and the performance is 0 (FR-006, FR-020).
- The run ends while the game asks whether the player wants to leave: the question disappears and the result is shown (FR-020).
- The session ends because of a technical failure: the game says so without a score and without a statement about the stake (FR-018).
- The address of the game is opened directly, without a page around it: the game says that it has to be opened in the arcade (FR-019).
- The browser does not allow sound before the first input: the game starts silent, and sound begins after the first input (FR-015).
- The phone is held sideways: the whole field stays visible at its proportions, with empty space at its sides (FR-013).
- A preference has an unknown language: the game uses English (FR-015).

## Requirements *(mandatory)*

All lengths are in units of the field, whatever the size of the screen. All times are times of play, which stand still during a pause and while a continue is offered.

### Functional Requirements

#### FR-001: Ship and field

`req:meteor-rush/fr-001#1`

The field MUST be 360 units wide and 640 units high. The ship MUST be a circle with a radius of 14 units whose centre is 592 units below the top. It MUST start in the middle and move horizontally towards its latest target at 300 units per second, with its centre between 16 and 344 units from the left. A stop MUST keep it where it is.

Needs: impl, test

#### FR-002: Meteor waves

`req:meteor-rush/fr-002#1`

The field MUST have 8 lanes of 45 units. Meteors MUST be circles with a radius of 18 units that appear above the field in the middle of a lane and fall straight down. All meteors of one wave MUST appear at the same time in different lanes. The first wave MUST come after 2 seconds, and the time of play MUST decide all waves as follows.

| Time of play | A wave every | Meteors in a wave | Speed in units per second |
|---|---|---|---|
| 0 to 30 s | 2.0 s | 2 | 200 |
| 30 to 60 s | 1.6 s | 3 | 240 |
| 60 to 90 s | 1.2 s | 4 | 280 |
| 90 to 120 s | 1.0 s | 5 | 320 |

An interval includes its start and excludes its end. The second, third and fourth interval start with a wave.

Needs: impl, test

#### FR-003: Always a way through

`req:meteor-rush/fr-003#1`

Each wave MUST leave at least 3 neighbouring lanes free as its passage. The passage MUST move by at most 2 lanes from one wave to the next, so that both always share a lane.

Needs: impl, test

#### FR-004: Stars

`req:meteor-rush/fr-004#1`

A run of 120 seconds MUST have exactly 24 stars, the first after 1 second and then one every 5 seconds. A star MUST be a circle with a radius of 12 units that falls at the speed of the meteors of that time, in a lane that belongs to the passage of both the latest wave and the next one. Before the first wave only the next passage counts. Touching the ship MUST collect a star once, also while the ship is protected. A star that leaves the field is lost.

Needs: impl, test, test:meteor-rush/fr-004-same-step

#### FR-005: Lives and hits

`req:meteor-rush/fr-005#1`

A run MUST start with 3 lives. A meteor that touches an unprotected ship MUST take exactly 1 life and disappear, and the ship MUST then be protected for 1 second. Meteors MUST have no effect on a protected ship.

Needs: impl, test, test:meteor-rush/fr-005-two, test:meteor-rush/fr-005-touching

#### FR-006: Score

`req:meteor-rush/fr-006#1`

The score MUST be 10 for each full second of play plus 50 for each collected star, so at most `1200 + 1200 = 2400`. It MUST never fall.

Needs: impl, test

#### FR-007: End of a run

`req:meteor-rush/fr-007#1`

A run MUST end as completed after 120 seconds of play. It MUST stop with a defeat when the last life is lost before that. If both happen in the same step, the run MUST be completed.

Needs: impl, test, test:meteor-rush/fr-007-last-step

#### FR-008: Performance

`req:meteor-rush/fr-008#1`

The performance MUST be `min(1000, floor(score × 1000 / 2400))`. For example, a score of 700 gives 291, 1200 gives 500, and 2400 gives 1000. Every result MUST contain the outcome, the score, the performance, the time of play, the number of collected stars and the number of hits.

Needs: impl, test

#### FR-009: Effect of a continue

`req:meteor-rush/fr-009#1`

A continue after a defeat MUST let the same run go on with 1 life and 2 seconds of protection. It MUST remove all meteors from the field and MUST keep the time of play, the score, the position of the ship and the stars on the field. The rules MUST only allow a continue while the run is defeated and at least 10 seconds of play are left.

Needs: impl, test, test:meteor-rush/fr-009-star, test:meteor-rush/fr-009-late, req:game-server/fr-013#*

#### FR-010: Only intents from the player

`req:meteor-rush/fr-010#1`

The rules MUST accept only two commands from the player: a target position and a stop. Any other or malformed command MUST be refused without a change to the run. Positions, hits, stars, lives, time, score and end MUST be decided on the server alone, whatever the game client sends or shows. The client MUST NOT receive the random seed, or meteors, stars and passages that did not appear yet.

Needs: impl, test, test:meteor-rush/fr-010-malformed, req:game-server/fr-002#*

#### FR-011: Reproducible run

`req:meteor-rush/fr-011#1`

The rules MUST advance in fixed steps of 50 milliseconds. The same seed and the same commands at the same steps MUST always give the same run and result, however much time passes between two steps. The length of a step MUST never vary.

Needs: impl, test, req:game-server/fr-003#*

#### FR-012: Controls

`req:meteor-rush/fr-012#1`

The player MUST be able to steer with the left and right arrow keys or A and D, which move the ship while they are held, and with a mouse or a finger, whose horizontal position on the field is the target. Each kind MUST be sufficient for a complete run, and changing between them MUST be possible at any time. The ship MUST stop when the window loses the focus while a key is held.

Needs: impl, test, test:meteor-rush/fr-012-both-keys, test:meteor-rush/fr-012-focus, req:game-integration/fr-005#*

#### FR-013: Display on every screen

`req:meteor-rush/fr-013#1`

The game MUST show the whole field at its proportions together with the lives, the remaining seconds and the score, without scrolling, from 320 by 480 pixels in portrait and from 480 by 320 pixels in landscape. Meteors and stars MUST differ in shape and not only in colour. Buttons MUST be at least 44 by 44 pixels.

Needs: impl, test

#### FR-014: Offers after a defeat and after the end

`req:meteor-rush/fr-014#1`

In a paid session the game MUST show an offered continue with its remaining time, the present score, the highest score that can still be reached, and a way to decline it, and after the end a way to ask for an extra attempt. It MUST only request the purchase and MUST go on only after the platform confirmed it. A declined or failed purchase MUST leave the offer, while it is still open, or the result visible with an understandable message.

Needs: impl, test, test:meteor-rush/fr-014-declined, test:meteor-rush/fr-014-attempt, req:game-integration/fr-012#*, req:game-integration/fr-013#*

#### FR-015: Preferences

`req:meteor-rush/fr-015#1`

The game MUST apply the language, theme and sound of the platform at the start and within 1 second after a change, without interrupting the run. Without a value it MUST use English, the dark theme and no sound. Every visible text MUST come from a catalog of texts, with English for a missing translation.

Needs: impl, test, test:meteor-rush/fr-015-language, test:meteor-rush/fr-015-blocked, req:game-integration/fr-017#*

#### FR-016: Reduced motion

`req:meteor-rush/fr-016#1`

With reduced motion the game MUST show no shaking, no moving background, no particles and no flashing, while ship, meteors and stars still move. In every setting nothing may flash more than 3 times per second.

Needs: impl, test

#### FR-017: Text for assistive technology

`req:meteor-rush/fr-017#1`

Everything except steering by pointer MUST work with the keyboard and a visible focus. The start, each lost life, a pause, an offer and the result MUST be available as text for assistive technology. The controls MUST be explained as text before the first command, together with the statement that the game needs sight of the field.

Needs: impl, test

#### FR-018: Interruption

`req:meteor-rush/fr-018#1`

Until the first state arrives, the game MUST say that it is loading. While the platform reports a pause, the game MUST say that the run is paused and MUST ignore steering. After it resumes, the game MUST show the present state of the server. After a technical failure, the game MUST say that the run was ended, without a score and without a statement about the stake. The game MUST offer no pause of its own, and hiding the tab MUST NOT stop the run.

Needs: impl, test, test:meteor-rush/fr-018-loading, test:meteor-rush/fr-018-hidden, test:meteor-rush/fr-018-failed, req:game-integration/fr-007#*

#### FR-019: Demo and independence

`req:meteor-rush/fr-019#1`

The game MUST be buildable, releasable and completely playable alone while no part of the platform runs. A demo session MUST have the same rules for the run as a paid one. It MUST offer no continue and no extra attempt, MUST say that the result does not count, and MUST be able to start another demo run. Opened without a page around it, the game MUST say that it has to be opened in the arcade.

Needs: impl, test, test:meteor-rush/fr-019-demo, test:meteor-rush/fr-019-alone, req:game-server/fr-019#*

#### FR-020: Leaving

`req:meteor-rush/fr-020#1`

The player MUST be able to leave a run at any time. The game MUST ask once whether the player wants to leave, and MUST say that the run ends with its present score. The run MUST go on until the player confirms.

Needs: impl, test, test:meteor-rush/fr-020-ended, req:game-integration/fr-009#*

#### FR-021: Reference players

`req:meteor-rush/fr-021#1`

The game MUST provide programs that play complete runs at three levels of skill for tests, simulations and load tests. They MUST only use what a player can see and the two commands, and the same seeds MUST give the same run. Over 1000 runs with different seeds, the median performance MUST be 200 to 400 for the weak, 400 to 600 for the average and 700 to 950 for the strong program.

Needs: impl, test

### Key Entities

- **Run**: One attempt with time of play, lives, score, ship, meteors, stars and the number of the current step. It exists only while it is played.
- **Wave**: Meteors that appear together, with the passage they leave.
- **Star**: An object worth 50 points that is collected at most once.
- **Command**: A target or a stop. It is an intent and never a result.
- **Result**: Outcome, score, performance, time of play, stars and hits.
- **Reference player**: A program with a level of skill that plays like a person would, with delay and mistakes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: The best result is always possible

`req:meteor-rush/sc-001#1`

For each of 1000 different seeds, a simulated player who knows the passages and only uses the two commands reaches a score of 2400 without a hit.

Needs: test

#### SC-002: No impossible result

`req:meteor-rush/sc-002#1`

For 1000 runs with random commands and random continues, the score stays between 0 and 2400 and never falls, the performance stays between 0 and 1000, and no run lasts longer than 120 seconds of play.

Needs: test

#### SC-003: A complete run with each kind of input

`req:meteor-rush/sc-003#1`

A run from the start to its result succeeds with the keyboard alone, with a mouse alone and with touch alone.

Needs: test

### Outcomes Checked by Hand

- **Difficulty**: the median performance of people who played at least five runs is between 400 and 600. The target of 500 is a hypothesis. The reference
  players give a first indication, and only people can confirm it.
- **Understandable at once**: at least 8 of 10 people who never saw the game steer the ship on purpose within 10 seconds after the start.
- **Fair feeling**: at least 8 of 10 people agree that their last hit was visible and avoidable on their own connection.

## Clarifications

### Session 2026-12-27

- Q: How is it ensured that no run is impossible? → A: Each wave leaves a passage of at least 3 of 8 lanes that shifts by at most 2, and stars appear only in a lane shared by two passages (decided by the design, delegated by the owner)
- Q: How does the shower become harder? → A: In four intervals of 30 seconds with fixed values for frequency, number and speed (decided by the design, delegated by the owner)
- Q: Is the ship protected after an ordinary hit? → A: For 1 second, so that one mistake costs one life. A continue gives 2 seconds (decided by the design, delegated by the owner)
- Q: What does a continue remove from the field? → A: Meteors only. Stars stay, so that a purchase never lowers the score that can be reached (decided by the design, delegated by the owner)
- Q: Is a continue always possible after a defeat? → A: Only with at least 10 seconds of play left. The offer names the highest score that can still be reached, so that nobody pays without knowing (decided by the design, delegated by the owner)
- Q: Where do the simulated players for the economy come from? → A: The game provides three programs that play its real rules. Their skill was chosen by a sketch and says nothing about people (decided by the design, delegated by the owner)
- Q: What counts if the last life is lost at 120 seconds? → A: The run is completed. A continue at this moment would have no use (decided by the design, delegated by the owner)
- Q: Can the player pause? → A: No. A pause would give time to plan in a game of reaction (decided by the design, delegated by the owner)
- Q: Can the game be played without seeing it? → A: No, and it says so. Memory Grid is the game with full support for screen readers (decided by the design, delegated by the owner)

## Assumptions

- All numbers of the rules are hypotheses about difficulty and fun. Nobody has played the game yet. Changing one raises the revision of its requirement.
- game-integration, game-server and game-sessions provide the functions in the table above. The game works with a stand-in for them until they exist.
- The catalog gets 2400 as the highest score and 115 seconds as the shortest duration of a completed run. A completed run takes 120 seconds of play. The 5 seconds between them tolerate
  small differences between the clocks of the platform and of the game, so that no complete run is refused. An administrator enters both values from this specification.
- The delay between a command and its effect depends on the connection of the player. Goals for the part of the server belong to platform-quality.
- All pictures, sounds and names are original and are created during the implementation: a ship, a meteor and a star, each readable in both themes, a background, and
  sounds for a star, a hit, a defeat and a completed run. No asset exists yet.
- The game keeps nothing between two runs. The best score of a player is shown by the platform.

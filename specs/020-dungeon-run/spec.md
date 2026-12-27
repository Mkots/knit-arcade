# Feature Specification: Dungeon Run

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: In implementation. Review by a person is open

**Not implemented yet**: FR-013, FR-014, FR-015, FR-016, FR-017, FR-018, FR-019, FR-020, SC-002, SC-003

**Input**: From the brief of the owner: a small roguelike as one of three original games, with rules on the Game Server, playable with
keyboard, mouse and touch, on the platform and alone in demo mode.

## Goal and Scope

A knitted hero climbs down through five small floors. Every step is a decision: open the chest or save health, fight or walk around, take the stairs or
wait. A run takes a few minutes and has one result between 0 and 1000.

**In scope**: the rules, the score, the game client with its input, presentation and texts, the journal that the game saves, and its use of the game protocol.

**Out of scope, with the feature that owns it**:

| Subject | Feature |
|---|---|
| Stake, payout, price, number and time window of continues, refund, settlement | game-sessions (007) |
| Running the rules, connection, reconnection, pause, limits for commands, standalone host | game-server (022) |
| Methods, events and capabilities of the protocol, confirmation of purchases | game-integration (006) |
| Storing the journal, its size limit, revisions, deletion | game-storage (017) |
| Quests and achievements themselves | daily-quests (013), achievements (012) |
| Entry in the catalog, page of the game, ranking | game-catalog (005), leaderboards (016) |
| Simulation of the balance, load | platform-quality (028) |

Not planned: items to carry, character classes, more than five floors, several heroes, resuming an unfinished run from a saved game.

**Actors**: a **player** in a paid session, a **guest** or player in a demo session, a **developer** who runs the game alone.

## Clarifications

### Session 2026-12-27

- Q: Which monsters are there, and how do they act? → A: Moths act every turn, button beetles every second one. Both walk the shortest way to the hero.
  Few and predictable rules make a turn a decision and no guess (decided by the design, delegated by the owner)
- Q: How many monsters are there? → A: 3 on the first floor and 9 on the last one. A rough trial with fewer was too easy (decided by the design, delegated by the owner)
- Q: What does a player see? → A: The complete current floor with all monsters and their health, and nothing about later floors (decided by the design,
  delegated by the owner)
- Q: Must all monsters be beaten to leave a floor? → A: No. The stairs clear the floor. Beaten monsters give no points, because fighting would then be worth more than
  thinking (decided by the design, delegated by the owner)
- Q: Does health come back? → A: Only through a continue. Health is the resource of the run and is worth points at its end (decided by the design, delegated by the owner)
- Q: What happens at the limit of turns or time? → A: The run ends as defeated with its score, and without the offer of a continue, because more health would not help
  (decided by the design, delegated by the owner)
- Q: Are monsters next to the hero pushed away or removed after a continue? → A: Removed. Pushing needs free cells, which may not exist (decided by the design,
  delegated by the owner)
- Q: Does a command that cannot be carried out cost a turn? → A: No (decided by the design, delegated by the owner)
- Q: Can an unfinished run be saved? → A: No. The journal only remembers. A run that could be restored could also be repeated until it succeeds (decided by the design,
  delegated by the owner)
- Q: What happens to the journal when two devices saved it? → A: The game joins both versions and saves once more (decided by the design, delegated by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Play a run (Priority: P1)

A person starts a run, moves turn by turn through the floors, and gets a score that they can understand.

**Why this priority**: It is the game. Everything else is worth nothing without it.

**Independent Test**: Play a run with a fixed seed and a known list of commands, and compare every state and the score with the expected ones.

**Acceptance Scenarios**:

1. **Given** a new run, **When** it starts, **Then** the hero stands at the entrance of floor 1 with 10 health, and the score is 0.
2. **Given** a moth on the next cell, **When** the hero moves towards it, **Then** the hero attacks, stays on the same cell, and the moth is gone.
3. **Given** a closed chest on the next cell, **When** the hero moves there, **Then** the chest is open and the score is 40 higher.
4. **Given** floor 5 and 6 health, 4 opened chests so far, **When** the hero takes the stairs, **Then** the run is completed with a score of
   600 + 160 + 120 = 880.
5. **Given** a changed game client, **When** it sends a score or a position, **Then** the command is refused and the run does not change.

---

### User Story 2 - Play with any device and without seeing the picture (Priority: P1)

A person plays with a keyboard, a mouse, a finger or a screen reader, with the same choices in each case.

**Why this priority**: The platform is made for phones first, and its principles require that everybody can use an interface.

**Independent Test**: Finish the same run once with each kind of input, and once by using only the texts and buttons.

**Acceptance Scenarios**:

1. **Given** a screen that is 320 pixels wide, **When** a run is shown, **Then** the complete floor, the state and all controls are visible without scrolling sideways.
2. **Given** a screen reader, **When** a turn ends, **Then** what happened and the health are read out once.
3. **Given** the setting for reduced motion, **When** the hero moves, **Then** the new state appears without an animation.

---

### User Story 3 - Go on or try again (Priority: P2)

A player who was defeated buys a continue, or starts another run from the end screen.

**Why this priority**: Both purchases are promised by the platform. The game is complete without them.

**Independent Test**: Lose a run in a paid session, continue it, lose again, finish, and start an extra attempt.

**Acceptance Scenarios**:

1. **Given** a defeat on floor 3 in a paid session, **When** the player buys a continue, **Then** the hero stands on the same cell with 5 health and no monster
   next to it.
2. **Given** a defeat, **When** the player declines, **Then** the run ends with the points collected so far.
3. **Given** the end screen in a paid session, **When** the player chooses another attempt and confirms it, **Then** a new run starts in the same frame.
4. **Given** a demo session, **When** the hero is defeated, **Then** the run ends at once, and the game offers no continue.

---

### User Story 4 - Come back (Priority: P3)

A returning player finds the journal: how many runs there were, the deepest floor, the colour of the hero, and what is still to do in quests and achievements.

**Why this priority**: It gives a reason to return and shows saving, but no run depends on it.

**Independent Test**: Finish a run, open the game on another device, and compare the journal. Then make saving fail and play a run.

**Acceptance Scenarios**:

1. **Given** a finished tutorial, **When** the player opens the game again, **Then** the tutorial does not start by itself.
2. **Given** a failure of saving, **When** the player plays, **Then** the run works completely, and the game says that the journal was not saved.
3. **Given** a quest that this run completed, **When** the platform reports it, **Then** the end screen shows it as completed.

---

### User Story 5 - Play while the platform is off (Priority: P2)

A developer or a visitor of the demo plays the complete game with nothing but its client and its own Game Server.

**Why this priority**: Games are independent of the platform, and this is the proof.

**Independent Test**: Start the demo without web application, Platform API and database, and finish a run.

**Acceptance Scenarios**:

1. **Given** no running platform, **When** a person starts the demo, **Then** a run can be played to its end and repeated.

---

### Edge Cases

- The generator finds no valid floor: after 200 tries it takes a fixed layout, so a run never fails to start (FR-002).
- The hero moves against a wall or the border: nothing changes, no turn is used, and the client is told so (FR-004).
- A command arrives after the end of the run: it is refused and the result stays (FR-012).
- Two monsters want the same cell: the one with the lower number goes there, the other one chooses again or stays (FR-005).
- A monster has no way to the hero, because another monster, the chest or the stairs block it: it stays (FR-005).
- Two monsters attack and the first one takes the last health: the second one does nothing any more, and the health is 0, never less (FR-005, FR-006).
- The hero takes the stairs of floor 5 in turn 300: the run is completed, not defeated (FR-009).
- The hero is defeated in turn 300: the run ends without the offer of a continue (FR-009).
- The time runs out while the player decides about a continue: it cannot, because this time does not count (FR-009).
- A defeat on floor 1 without a chest: the score is 0, and that is a valid result (FR-008).
- All eight cells around the hero have monsters or walls after a continue: the monsters are gone, and the walls stay (FR-010).
- The player holds a key down: the next step is sent only when the last one was answered (FR-013).
- The player leaves the run: it ends with the points so far, without points for health (FR-008).
- The player ends the run while a continue is offered: the run counts as defeated and not as abandoned, with the points so far (FR-019).
- The journal has a newer format than the game knows: the game uses its defaults and never saves over it (FR-017).
- The journal has invalid content, such as an unknown colour: only the invalid field gets its default (FR-016).
- Another device saved the journal in the meantime: both are joined (FR-017).
- The browser cannot draw the picture: the game says so and is played with texts and buttons (FR-015).
- The platform names no quest and no achievement: the part for them is missing, without an empty box (FR-018).
- A technical failure ends the run: the game says so and shows no score, and what happens to the stake is said by the platform (FR-019).
- The balance is too small for a continue or another attempt: the platform declines, the game says so, and the end screen stays usable (FR-019).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Floors of a run

`req:dungeon-run/fr-001#1`

A run MUST have five floors of 7 × 7 cells that are made from the seed of the run. Each floor has exactly one entrance, one staircase, one closed chest, eight walls and the monsters of this table. No
two of these share a cell.

| Floor | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Moths | 2 | 3 | 3 | 4 | 4 |
| Button beetles | 1 | 2 | 3 | 4 | 5 |

Needs: impl, test

#### FR-002: Every floor can be solved

`req:dungeon-run/fr-002#1`

On every floor all cells without a wall MUST be connected by steps in four directions, also when the staircase counts as a wall. The staircase is at least six
steps away from the entrance, and each monster at least three. If 200 tries give no such floor, a fixed layout for that floor that fulfils FR-001 and this
requirement MUST be used.

Needs: impl, test, test:dungeon-run/fr-002-fallback

#### FR-003: Same seed, same run

`req:dungeon-run/fr-003#1`

The same seed and the same commands and continues at the same times of play MUST always give the same states and the same result. Neither the client nor the journal can choose the seed.

Needs: impl, test, req:game-server/fr-003#*

#### FR-004: One action in each turn

`req:dungeon-run/fr-004#1`

In each turn the hero MUST do exactly one of these: step to a free neighbouring cell up, down, left or right, attack a monster there by moving towards it, or wait. An
attack takes 1 health from the monster, and a monster without health disappears. A move against a wall or the border MUST be answered as impossible and
use no turn.

Needs: impl, test, test:dungeon-run/fr-004-blocked

#### FR-005: Monsters act by simple rules

`req:dungeon-run/fr-005#1`

After the action of the hero, the monsters MUST act one after the other in the order of their numbers, which they got with the floor:

| Kind | Health | Damage | Acts |
|---|---|---|---|
| Moth | 1 | 1 | In every turn |
| Button beetle | 2 | 2 | In every second turn since the hero arrived on the floor |

A monster next to the hero in one of the four directions attacks. Any other one steps to the free neighbouring cell that is closer to the hero, counted in steps
around walls, the staircase and a closed chest, without regard to other monsters. Between equal cells the order is up, right, down, left. Without a closer free cell it stays. Monsters
never enter the staircase or a closed chest. When the hero has no health left, the remaining monsters do nothing.

Needs: impl, test, test:dungeon-run/fr-005-contention

#### FR-006: Health of the hero

`req:dungeon-run/fr-006#1`

The hero MUST start a run with 10 health. Health is never below 0 or above 10, it is kept from floor to floor, and nothing but a continue restores it.

Needs: impl, test, test:dungeon-run/fr-006-zero

#### FR-007: Chest and stairs

`req:dungeon-run/fr-007#1`

Stepping on a closed chest MUST open it for the rest of the floor. Stepping on the staircase MUST clear the floor at once, before any monster acts, and
put the hero at the entrance of the next floor. On floor 5 it completes the run. Neither needs beaten monsters.

Needs: impl, test

#### FR-008: Score and performance

`req:dungeon-run/fr-008#1`

The score MUST be 120 for each cleared floor, plus 40 for each opened chest, plus 20 for each remaining health of a completed run. A defeated or abandoned run gets nothing for
health. The performance MUST be equal to the score, so both are between 0 and 1000.

| Run | Calculation | Performance |
|---|---|---|
| Completed, 5 chests, 10 health | 600 + 200 + 200 | 1000 |
| Completed, 4 chests, 6 health | 600 + 160 + 120 | 880 |
| Defeated on floor 3 with 3 chests | 240 + 120 | 360 |
| Defeated on floor 1 without a chest | 0 | 0 |

Needs: impl, test, test:dungeon-run/fr-008-left

#### FR-009: Limits of turns and time

`req:dungeon-run/fr-009#1`

A run MUST end as defeated, without the offer of a continue, after its 300th turn or after 600 seconds of play, whichever is first. Time in which the run is paused or waits for the
decision about a continue does not count. A turn that began within both limits is carried out completely, and if it completes the run, the run is completed.

Needs: impl, test, test:dungeon-run/fr-009-last-turn, test:dungeon-run/fr-009-defeat, test:dungeon-run/fr-009-waiting, req:game-server/fr-010#*

#### FR-010: Continue after a defeat

`req:dungeon-run/fr-010#1`

A hero without health MUST be reported as a defeat that allows a continue, unless a limit of FR-009 is reached. Whether it is offered is decided by game-sessions and game-server. An applied continue MUST set the health to 5, leave the
hero on the same cell, and remove all monsters from the eight cells around it. Turns, time, score, and everything else on the floor stay as they are.

Needs: impl, test, test:dungeon-run/fr-010-surrounded, req:game-server/fr-013#*

#### FR-011: Only the visible part is sent

`req:dungeon-run/fr-011#1`

The state for the client MUST contain the complete current floor, all monsters with kind, health and whether they act in the next turn, what happened in the last turn, health, score, floor, and the remaining turns and
time. It MUST NOT contain the seed or anything about later floors.

Needs: impl, test, req:game-server/fr-002#*

#### FR-012: The client only sends intents

`req:dungeon-run/fr-012#1`

The rules MUST accept only two commands, a move with one of four directions, and waiting. Everything else, and every command while the run is not being
played, MUST be refused without changing the run.

Needs: impl, test, test:dungeon-run/fr-012-ended

#### FR-013: Keyboard, mouse and touch

`req:dungeon-run/fr-013#1`

Every action MUST be possible in each of these ways: with the arrow keys or W, A, S and D and the space bar for waiting, with a click or tap on a neighbouring cell or on the hero for
waiting, and with five buttons on the screen of at least 44 × 44 pixels. The client sends the next command only after the answer to the last one, and input in between is dropped.

Needs: impl, test, test:dungeon-run/fr-013-held

#### FR-014: Understandable state

`req:dungeon-run/fr-014#1`

During a run the game MUST show floor, health, score, remaining turns and remaining time as text, and MUST warn once when 30 turns and once when 60 seconds are left. All of
this, the complete floor and the controls MUST fit a width of 320 pixels without scrolling sideways. Until the first state arrives, the game MUST say that it is loading. No information is given by colour or sound alone.

Needs: impl, test, test:dungeon-run/fr-014-loading

#### FR-015: Playable without the picture

`req:dungeon-run/fr-015#1`

The game MUST offer the current floor as text: the position of the hero, what is in the four neighbouring cells, and direction and distance of the staircase, the chest and each monster. After
each turn assistive technology MUST be told once what happened and how much health is left. Together with the buttons of FR-013 this MUST be enough to finish a run, also when the browser cannot draw the
picture.

Needs: impl, test, test:dungeon-run/fr-015-no-picture

#### FR-016: Journal

`req:dungeon-run/fr-016#1`

The game MUST keep a journal with the number of finished runs, the deepest floor reached, whether the tutorial was closed, and the chosen colour of the hero, one of four. It
is saved after a run ended, the tutorial was closed or the colour changed. A missing or invalid field gets its default: 0, 0, not closed, first colour. The journal MUST NOT have any influence
on rules, seed or result.

Needs: impl, test, test:dungeon-run/fr-016-empty, test:dungeon-run/fr-016-invalid, req:game-storage/fr-002#*

#### FR-017: Journal survives failures and other devices

`req:dungeon-run/fr-017#1`

If another device saved in between, the game MUST join both journals and save once more: its own unsaved runs are added to the stored number, the deeper floor counts, a closed
tutorial stays closed, and the colour is the one chosen last in this window, otherwise the stored one. If loading or saving fails, the run MUST stay playable, and the game says that the
journal was not saved. After a failed loading, or with a format newer than the game knows, it MUST NOT save.

Needs: impl, test, test:dungeon-run/fr-017-newer, test:dungeon-run/fr-017-conflict, req:game-storage/fr-003#*, req:game-storage/fr-006#*

#### FR-018: Quests and achievements of the player

`req:dungeon-run/fr-018#1`

The start screen and the end screen MUST show the quests and achievements that the platform names for this game, with their progress, and update them when the platform reports a
change. Without any, as in a demo session, this part is not shown.

Needs: impl, test, test:dungeon-run/fr-018-empty, req:game-integration/fr-016#*

#### FR-019: End screen, extra attempt and leaving

`req:dungeon-run/fr-019#1`

After a run the game MUST show how the score came about, by cleared floors, chests and health, and MUST offer another attempt. In a paid session the game only asks the platform for it, and starts when the
platform starts the new run. If the platform declines, the reason is shown, and the offer or the end screen stays. In a demo session another attempt is free, and the game says that the result does not count. A run that ended because of a technical
failure is shown as such, without a score. A run can be left at any time after a question. While a continue is offered, the player MUST be able to end the run without another question, and the game MUST show it as defeated.

Needs: impl, test, test:dungeon-run/fr-019-declined, test:dungeon-run/fr-019-failed, test:dungeon-run/fr-019-demo, test:dungeon-run/fr-019-offer-ended, req:game-integration/fr-013#*, req:game-integration/fr-014#*

#### FR-020: Preferences, tutorial and sound

`req:dungeon-run/fr-020#1`

The game MUST follow language, theme, sound and reduced motion as given by the platform, also when they change during a run. Without a value it uses English, the dark theme and no sound. A missing translation is shown in English. With reduced motion there are no moving
transitions, and otherwise an animation takes at most 200 milliseconds and never delays the next command. At the first start a tutorial of at most four steps explains moving,
attacking, chest and stairs. It can be skipped and opened again.

Needs: impl, test, req:game-integration/fr-017#*

## Use of the Game Protocol

The game asks for the capabilities `play`, `purchases`, `storage`, `progress` and `preferences`. It uses every method and event of
game-integration (006). The names and payloads belong there. The table says who does what for this game.

| Function | Game client | Page of the platform | Behind it | Back in the game |
|---|---|---|---|---|
| Start | `play.ready` when everything is loaded | Connects to the Game Server with a ticket, or as a demo | Game Server creates a run in the module of this game | `play.started`, `play.state` with floor 1 |
| Step, attack, wait | `play.command` with a direction or waiting | Passes it on | The module plays one turn, or refuses an impossible move | `play.state` with the new state, or `play.command_handled` with the reason |
| Lost connection | Blocks input | Connects again within the allowed time | Game Server pauses the run and its time | `play.paused`, `play.resumed`, `play.state` |
| Continue | `purchase.request` for `continue`, after `play.continue_offered` | Asks the player, outside of the frame | Platform API charges, Game Server applies it, the module sets 5 health | `play.state`, or the reason why not |
| Leave | `play.exit` | Passes it on | Game Server ends the run as abandoned, or as defeated while a continue is offered. Platform API settles it | `play.ended` |
| End | nothing | Shows what the result is worth | Module gives the score, Game Server reports it, Platform API settles it | `play.ended` with outcome, score and performance |
| Extra attempt | `purchase.request` for `extra_attempt` | Asks the player, outside of the frame | Platform API charges a new paid session, Game Server creates a new run | `play.started` |
| Journal | `storage.load` at the start, `storage.save` as in FR-016 | Adds player and game, which the game never names | Platform API stores the document | Document and revision, or `storage_conflict` |
| Quests, achievements | `progress.list` | Asks for those of this game | Platform API | The list, later `progress.updated` |
| Preferences | nothing | Knows the settings of the visitor | nothing | `preferences.changed` |

In a demo session the journal lives in the page until it is closed, progress is empty, and purchases are declined. Another attempt is then free: the game asks for a new run
with `play.ready`. A lost connection ends a demo as a technical failure.

#### FR-021: Reference players

`req:dungeon-run/fr-021#1`

There MUST be three programs that play a run with the skill of a beginner, an average player and a careful player. They MUST decide only from what a client gets, and the
same seeds MUST give the same runs. Over 1000 runs with the same seeds for each program, the median performance MUST rise from the first to the third by at least 50 each time.

Needs: impl, test

### Key Entities

- **Run**: One attempt with a seed, a current floor, health, a number of turns, a time of play, cleared floors, opened chests and an outcome. It exists only while it is played.
- **Floor**: 49 cells with walls, an entrance, a staircase, a chest and monsters.
- **Monster**: Has a number, a kind, a position and health.
- **Command**: What the player wants to do in the next turn.
- **Journal**: What the game remembers about one player. It has a format number, at first 1.

## Assets

All of them are original and made for this game. None exists yet.

| Kind | Needed |
|---|---|
| Pictures | Hero in four colours with standing, attacking and hurt. Moth and button beetle with standing and attacking. Floor, wall, entrance, staircase, chest closed and open. Each readable in the light and the dark theme |
| Sounds | Step, hit, hurt, chest, stairs, defeat, completed. No music |
| Texts | Tutorial, states, events of a turn, reasons for a declined purchase, all in English |

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: No floor without a solution

`req:dungeon-run/sc-001#1`

For 10 000 different seeds, all 50 000 floors fulfil FR-001 and FR-002.

Needs: test

#### SC-002: Complete with every kind of input

`req:dungeon-run/sc-002#1`

The same run is finished with the same result by keyboard only, by mouse only, by touch only, and by the texts and buttons only.

Needs: test

#### SC-003: Independent of the platform

`req:dungeon-run/sc-003#1`

With web application, Platform API and database switched off, the demo is started, a run is finished and a second one is started, without a request to any of them.

Needs: test, req:game-server/fr-019#*

### Outcomes Checked by Hand

- **Balance**: the median performance of players is between 400 and 600. This is a hypothesis. A trial with a rough sketch of the rules is described in the [research](./research.md). The simulation of
  platform-quality (028) checks it with the reference players, and the numbers of monsters are the first to be corrected.
- **Originality**: a person confirms that pictures, sounds and texts were made for this game.
- **Screen reader**: a person who uses one finishes a run without help.

## Assumptions

- The limits of a run fit the platform: 600 seconds of play, 60 seconds of lost connection and two offers of a continue of at most 35 seconds each are 730 seconds, less than the longest paid
  session of game-sessions (007) minus the time that it allows for starting.
- The Game Server gives the module the seed and the time, keeps the order of the commands and drops repeated ones. The module has neither a clock nor randomness of its own.
- The number of continues, their price and the time to decide are known to the platform only. After the last one, a defeat ends the run.
- A run in a demo session has no continue, because a guest has nothing to pay with.
- A hidden window does not stop the time of a run. The connection is still there, and stopping would give time to think for free.
- If the window is closed during a run, the journal does not count this run. The result of a paid session does not depend on that.
- Every capability may be missing. Without `storage`, `progress`, `purchases` or `preferences` the game hides the function or uses defaults, and stays playable.

# Implementation Plan: Dungeon Run

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

The rules are a pure module that the Game Server runs. The client is a static application that draws the view with PixiJS, and has all texts and controls as native elements around the picture. Client and module share only the
schemas of the command and the view. A journal in game-storage remembers the player. Three programs play with the same rules, for the balance and for the load test.

## Technical Context

**Language/Version**: TypeScript 7. The module on Node.js 26, the client in current browsers

**Primary Dependencies**: PixiJS 8 and `@knit-arcade/game-sdk` for the client. Zod and `packages/game-module` for the module

**Storage**: None of its own. The journal is a document of game-storage

**Testing**: Vitest for module and client, Playwright for the browser, `fast-check` for generated runs (proposed)

**Target Platform**: Static files on an own origin, and a worker of the Game Server

**Project Type**: Game, with a client and a server module

**Performance Goals**: A turn needs less than 5 ms in the module. The first view loads less than 400 KB compressed. Measured on 27 December 2026: 0.2 ms for 99 of 100 turns, with a longest one of 19 ms on a busy machine, and about 205 KB for all files of the client

**Constraints**: The view is below 32 KB, the state below 256 KB. A width of 320 pixels. The game never gets a price, a balance or an identity

**Stack and decisions**: [games](../../.specify/memory/stack.md#games), [platform](../../.specify/memory/stack.md#platform), [testing](../../.specify/memory/stack.md#testing), [production](../../.specify/memory/stack.md#production).
Accepted: [ADR-0008](../../.specify/memory/adr/0008-connect-games-through-a-versioned-postmessage-protocol.md),
[ADR-0009](../../.specify/memory/adr/0009-settle-the-virtual-economy-on-the-server.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0013](../../.specify/memory/adr/0013-treat-every-game-as-untrusted-by-the-platform.md),
[ADR-0014](../../.specify/memory/adr/0014-build-and-deploy-each-game-independently.md).
**Proposed, needs acceptance by the owner before implementation**:
[ADR-0026](../../.specify/memory/adr/0026-run-game-rules-in-one-separate-game-server-with-a-worker-for.md),
[ADR-0027](../../.specify/memory/adr/0027-relay-the-traffic-of-games-through-the-page-of-the-platform.md),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md),
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md).

**Scale/Scope**: 5 floors of 49 cells, 2 kinds of monsters, 1 screen with 4 states. 20 players at the same time in the load test

## Constitution Check

The version in force is 1.0.0. The proposed amendment 2.0.0 is needed for the module. **The module must not be added to the Game Server before the owner accepts it.**

| Principle | Result |
|---|---|
| I. Specification First | Pass. All numbers and edge cases are in the specification |
| II. Verification Is Evidence | Pass. Two new sources of reports. The trial in [research.md](./research.md) is no evidence |
| III. Modular by Capability | Pass with 2.0.0, which allows a Game Server. 1.0.0 knows no place for the rules of a game outside of the one backend |
| IV. Server Authority | Pass. The client sends a direction or waiting. Everything else is decided in the module, and the value of the result by the Platform API |
| V. Games Are Independent and Untrusted | Pass with 2.0.0, which lets the Game Server import server modules. The client is built and released alone, and the demo needs no platform |
| VI. Strict and Explicit TypeScript | Pass. Commands, views, the journal and all events are parsed with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. The game can be finished without the picture and without a mouse. It is not rendered on a server, because it is no page of the web application |

## Design

Fields are in the [data model](./data-model.md). The interfaces belong to others: the [module](../022-game-server/contracts/game-module.md) and the
[methods for games](../006-game-integration/contracts/game-protocol-methods.md).

### Making a floor (FR-001, FR-002, FR-003)

`makeFloor(random, floor)` returns the floor and the next state of the random numbers:

1. Shuffle the 49 cells with `nextInt` (Fisher and Yates). The first 8 are walls, then come entrance, staircase, chest, moths and beetles.
2. Search from the entrance with the staircase as a wall. All 40 other cells without a wall must be reached.
3. Search again with the staircase as a free cell. It must be at least 6 steps away, and each monster at least 3.
4. If a check fails, shuffle again. After 200 tries take the layout for this floor from `fixed-floors.ts`.

`makeFloor` has the number of tries as an argument, so that a test can use 0. This is **case "The generator finds no valid floor in 200 tries"**. A test checks the five fixed layouts with the same function as all others.

### A turn (FR-004 to FR-007, FR-009, FR-012)

`onCommand` works on a copy:

1. A move to a wall or the border returns `rejected: "blocked"`. Nothing else changes (**case "The hero moves against a wall in the first turn"**).
2. A monster on the target cell loses 1 health and is removed at 0. Otherwise the hero steps there, or waits. A closed chest there is opened.
3. `turn` rises by 1. If the hero is on the staircase, `cleared` rises. On floor 5 the run is completed, otherwise the next floor is made, `turnOnFloor` is 0, and part 5 follows.
4. `turnOnFloor` rises by 1. The distances to the hero are calculated once, around walls, the staircase and a closed chest. Then each monster acts in the order of `number`. A beetle only acts when `turnOnFloor` is even. The second of **case "Two moths want the same free cell"**
   finds the cell taken, and looks at the next closer one or stays. Health never goes below 0, and at 0 the loop ends, which is **case "Two moths attack a hero with 1 health"**.
5. Without health the run is defeated, with `continueAllowed = turn < 300`. Otherwise it is defeated without a continue if `turn` is 300.

Completing comes in part 3 before the limit in part 5, which decides **case "The hero takes the stairs of floor 5 in turn 300"**. **Case "The hero loses the last health in turn 300"** is decided by `continueAllowed`.

The module has `tickRate: 1`. `tick` sets `playedMs`, and at 600 000 the run is defeated without a continue. The Game Server stops the time in a pause and during an offer, so **case "The player decides for 30 seconds after 599 seconds of play"** leaves one second. A command is handled between two
steps of time, so a turn is never cut.

A command after the end does not reach the module. If it did, the module would answer `rejected: "not_running"` (**case "A command arrives after the end of the run"**).

### Score (FR-008)

`score = 120 × cleared + 40 × chests + (completed ? 20 × health : 0)`, and `performance = score`. `result` works in every state, so leaving needs no rule of its own: **case "The player leaves on floor 4 with 3 chests and 7 health"** gives `360 + 120 = 480`.

### Continue (FR-010)

`continue` sets health to 5 and the status to `running`, and removes each monster whose distance is at most 1 in both directions. The turn in which the hero was defeated is over, so the next one begins with the player. Walls are not touched, also in **case "A defeat with monsters or walls on all
eight cells around the hero"**.

### View (FR-011)

`view.ts` builds each field by hand and never copies the state. A test compares the names in the view with a fixed list, and looks for the seed in the text of the view.

### Client

| Part | Does |
|---|---|
| `client-state.ts` | Turns each event of the SDK and each input into the next state. A pure function |
| `scene.ts`, `sprites.ts` | PixiJS: 7 × 7 cells, figures, animations |
| `controls.ts` | Turns keys, clicks and buttons into commands, one at a time |
| `status.ts` | Floor, health, score, turns and time as text, and both warnings |
| `description.ts` | The floor and the last turn in words |
| `journal.ts`, `journal-saving.ts` | Content of the journal, and joining and saving it |
| `progress.ts` | Quests and achievements |
| `start.ts`, `offer.ts`, `result.ts`, `leaving.ts` | Start screen, continue, end screen, question before leaving |
| `tutorial.ts`, `preferences.ts`, `sounds.ts`, `texts/` | As their names say |

**Start**: connect, and take the preferences. Load the pictures and the journal at the same time. Then show the start screen with quests, achievements and journal, and at the first start the tutorial. "Start" sends `play.ready`. The page allows 60 seconds between the handshake and `play.ready`, so the client
sends it at the latest after 45 seconds, and shows the floor behind the tutorial. Until the first `play.state` it says that the game is loading (FR-014).

**Commands (FR-013)**: at most one command is on its way. It is over when `lastSeq` of a `play.state` or `play.command_handled` reaches its number, when the request fails, or with `play.resumed`. Only then the next input counts. A held key counts again at that moment, because the
client knows which keys are down. This gives **case "A key is held down while the answer takes 1 second"**: one step in a second. `blocked` is said in words and shown as a short bump.

**Size (FR-013, FR-014)**: a cell has 44 pixels at a width of 320 and at most 64, so the floor needs 308 pixels, and each cell is large enough for a finger. Below it are the five buttons, and above it the state. In a low window the parts stand side by side.

**Words (FR-015)**: the description is a list next to the picture. After a new `turn`, one `<output>` gets one sentence for the whole turn, such as "You hit the moth. A beetle hits you. 6 health left." The state after a reload is described, but the last turn is not announced again.
If PixiJS cannot start, the picture is left out and the description becomes visible for everybody (**case "The browser cannot draw the picture"**).

**Preferences (FR-020)**: they change theme, language, sound and motion at the root and in the scene. Animations run after the state is already in place, last at most 200 ms, and are cut off by the next command. The browser allows sound after the first input. An error of the sound is ignored.

**Quests and achievements (FR-018)**: `progress.list` on the start screen, then each `progress.updated`. Empty lists or an error leave the part out (**case "The platform names no quest and no achievement"**).

**Offer and end (FR-019)**: `play.continue_offered` opens the offer with its time. "Go on" calls `purchase.request`, and "End the run" calls `play.exit` without another question. The Game Server
then ends the run as `defeated`, and only a run that is left while it is played or paused is `abandoned` (**case "The player ends the run while a continue is offered on floor 3 with 3 chests"**: `defeated` with a score of `240 + 120 = 360`). `play.ended` shows the sum of the score. In a paid frame, "Another attempt" calls `purchase.request` with `extra_attempt`, and in a demo `play.ready`.

| Answer to a purchase | What the player sees |
|---|---|
| Completed | The next `play.state` or `play.started` closes the screen |
| `insufficient_balance` | "You have too few beads." The screen stays, and the button can be used again (**case "The platform declines a continue because of the balance"**) |
| `cancelled`, `not_available`, `sign_in_required` | An explanation. The button is gone, and ending stays |
| `expired` | "The time was over." |
| `purchase_in_progress`, `unavailable`, unknown, no answer | "It did not work." The button can be used again |

`play.ended` with `failed` shows "The game stopped because of a technical problem" without a score, and says that the platform explains what happens to the stake (**case "The run ends because of a technical failure"**).

### Journal (FR-016, FR-017)

`journal-saving.ts` holds the last known document with its revision, and the unsaved changes. Saving happens after `play.ended`, after closing the tutorial and after a change of colour, and never twice at the same time.

| Situation | Behaviour |
|---|---|
| Nothing was saved yet | Defaults, revision 0 |
| Loading fails | Defaults, no save in this frame, a note |
| `formatVersion` above 1, when loading or in a conflict | Defaults, no save in this frame, a note (**case "The journal has format 2 and the game knows format 1"**) |
| An invalid field | Default for this field (**case "The journal names an unknown colour"**) |
| `storage_conflict` | Join with `current`, save once with its revision (**case "Another device saved 3 runs in between"**). Another conflict: keep the changes, a note |
| No answer | The same save once more, which game-storage answers like the first |
| `rate_limited`, `unavailable`, another error | Keep the changes until the next reason to save, a note |

Nothing of the journal is ever part of a command.

### Reference players (FR-021)

`reference-players.ts` exports `play(level, view, random)`, which returns a command. All three get only a view.

| Level | Behaviour |
|---|---|
| Beginner | Walks the shortest way to the chest, then to the staircase. Attacks what is next to it. A random direction in a quarter of the turns |
| Average | The same with 5 percent random moves. Waits with a chance of 70 percent when a monster is two steps away, to strike first |
| Careful | Tries all actions of the next two turns with the rules of `turn.ts`, and takes the one with the best health, chest and way |

Their random numbers are separate from those of the run. Platform-quality uses them for the simulation and the load test, and the shared tests of modules use the average one as `play`.

### Failure behaviour

| Failure | Behaviour |
|---|---|
| Connection lost | The Game Server pauses. The client blocks the input and shows the time that is left. A demo ends as failed |
| The module throws or hangs | Game-server ends the session as failed, and a paid one is refunded |
| PostgreSQL, Valkey or Platform API down | No effect on a run. Journal and progress are missing, purchases are declined |
| A view does not fit the schema | The client asks to load the game again, and sends nothing. The run stays on the server |

### Transition and release

The game is new, and nothing is migrated. The order of the first release: the Game Server with the module, the client at `dungeon.knit-arcade.win`, then the definition in the catalog with the highest score 1000 and the shortest duration of a completed session of 3 seconds. The shortest
possible run has 30 steps, and each one waits for the answer to the last, so nobody is faster. The value is an assumption and only finds defects. The steps for a new origin are in
[the runbook](../../docs/infrastructure/deployment.md#add-a-game). A change of the rules raises the major version of the module.

### Observability

The module writes nothing. Its `metrics` are stored with the result by game-sessions and show how far runs get. The client sends no error reports, like the one of Memory Grid. Counters about sessions belong to game-server.

## Test Strategy

| Layer | What is observed | Data, time and chance | Isolation |
|---|---|---|---|
| Unit, `games/dungeon-run/server` | States, views and results after written commands | A written floor for each rule, or a fixed seed. Time is the argument `elapsedMs` | Each test has its own state |
| Generated, the same suite | 10 000 seeds for floors, 1000 runs for each reference player, random commands | Fixed seeds, or `fast-check` that prints seed and shortest sequence | No shared state |
| Shared tests of modules from game-server | Repeatability, size of the view, range of the result, continue | Seeds of the kit | Own file `module.test.ts` |
| Unit, `games/dungeon-run` | Client state, commands, descriptions, journal after written events and answers | A stand-in for the connection of the SDK. The clock is an argument | Pure functions, no browser |
| End to end with a stand-in page | Size, focus, announcements, screens, and each message of the game | `tests/e2e/src/host-stand-in.ts` speaks the protocol with written events, or with the real module and a fixed seed. The clock of Playwright moves time | One page for each test |
| End to end alone | The demo to its end and a second run | A random seed. The test walks by the description, and only relies on an end | Own process and ports. Every request to another address fails the test |

SC-002 uses the stand-in page with the real module and a fixed seed, and one list of actions: keyboard and mouse in the project `desktop`, touch and the buttons found by their names in the project `phone`. FR-020 is observed with a list of running animations, and with the texts after a change of
language to one that does not exist. Whether sounds and pictures are good, and the use of a screen reader by a person, are checked by hand.

## Project Structure

### Documentation (this feature)

```text
specs/020-dungeon-run/
├── spec.md
├── edges.md
├── scenarios.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── tasks.md
└── checklists/requirements.md
```

There is no directory `contracts/`: the interfaces that this game uses belong to game-integration, game-server and game-storage.

### Source Code (repository root)

```text
games/dungeon-run/
├── package.json             # @knit-arcade/dungeon-run, scripts dev, build, demo, test
├── index.html
├── vite.config.ts           # port 4103
├── vitest.config.ts         # source dungeon-run
├── src/
│   ├── main.ts              # connects and joins the parts
│   ├── client-state.ts
│   ├── scene.ts, sprites.ts, pictures.ts, animation.ts
│   ├── controls.ts
│   ├── status.ts, description.ts
│   ├── journal.ts, journal-saving.ts, progress.ts
│   ├── start.ts, offer.ts, result.ts, leaving.ts
│   ├── tutorial.ts, preferences.ts, sounds.ts
│   ├── texts/en.ts, texts/index.ts
│   └── style.css
└── server/
    ├── package.json         # @knit-arcade/dungeon-run-server, exports ., ./messages, ./reference-players
    ├── vitest.config.ts     # source dungeon-run-server
    └── src/
        ├── index.ts         # the module for the registry of the Game Server
        ├── messages.ts      # command and view, version of the module
        ├── run.ts           # state, start, limits
        ├── floor.ts, fixed-floors.ts, distances.ts
        ├── turn.ts, monsters.ts
        ├── score.ts, continue.ts, view.ts
        └── reference-players.ts
tests/e2e/src/host-stand-in.ts # stand-in page, for all games
tests/e2e/src/dungeon-run/   # browser tests
infrastructure/stacks/dungeon-run.yaml
```

**Structure Decision**: Client and module are two packages, because they are released with different applications and may share nothing but the messages. The rules are split by what they decide, so each requirement has one place for its tag.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| The Game Server imports the module of a game (principle V of 1.0.0) | The result has to come from a server | A result from the client can be invented. Accepted only with the amendment 2.0.0 |

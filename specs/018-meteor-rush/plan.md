# Implementation Plan: Meteor Rush

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

Meteor Rush has two packages. The module `games/meteor-rush/server` calculates runs in steps of 50 ms inside of the Game Server. The client `games/meteor-rush` draws the states with Phaser, turns input into
two commands, and shows texts, offers and results as elements of the page. Both share only the schemas of command and view.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26 for the module, and in the browser for the client

**Primary Dependencies**: Phaser 4 and `@knit-arcade/game-sdk` for the client, `packages/game-module` of game-server for the module, Zod for both

**Storage**: N/A. A run lives in the memory of the Game Server. This feature has no table, no migration and no key in Valkey, so an empty Valkey changes nothing here

**Testing**: Vitest beside module and client, `fast-check` for random runs, Playwright with axe in `tests/e2e`

**Target Platform**: Current browsers from 320 by 480 pixels, in a sandboxed frame on an own origin. The module runs in a worker of the Game Server

**Project Type**: One game of the workspace, with a static client and a server module

**Performance Goals**: A step takes less than 0.2 ms in the module, so 40 runs need less than 16 % of one processor. The client draws 60 frames a second on a current phone

**Constraints**: 20 steps a second, a view below 1.5 KB, at most 30 commands a second and 64 MB for the module. The client loads only its own files

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [games](../../.specify/memory/stack.md#games),
[testing](../../.specify/memory/stack.md#testing), [production](../../.specify/memory/stack.md#production), [quality](../../.specify/memory/stack.md#quality).
Accepted: [ADR-0007](../../.specify/memory/adr/0007-deliver-games-as-cross-origin-iframes.md),
[ADR-0008](../../.specify/memory/adr/0008-connect-games-through-a-versioned-postmessage-protocol.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0013](../../.specify/memory/adr/0013-treat-every-game-as-untrusted-by-the-platform.md),
[ADR-0014](../../.specify/memory/adr/0014-build-and-deploy-each-game-independently.md),
[ADR-0019](../../.specify/memory/adr/0019-serve-static-applications-and-games-from-one-caddy-with.md).
**Proposed, needs acceptance by the owner before implementation**:
[ADR-0026](../../.specify/memory/adr/0026-run-game-rules-in-one-separate-game-server-with-a-worker-for.md),
[ADR-0027](../../.specify/memory/adr/0027-relay-the-traffic-of-games-through-the-page-of-the-platform.md),
[ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md) and
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md). Paid sessions also need
[ADR-0028](../../.specify/memory/adr/0028-authorize-game-sessions-with-signed-tickets-and-settle-them.md), and the demo does not.

**Scale/Scope**: 40 runs at the same time in the load model of platform-quality, with 10 commands a second each. One field, one language

## Constitution Check

Checked against version 1.0.0, which is in force. The server module needs the proposed amendment 2.0.0.

| Principle | Result |
|---|---|
| I. Specification First | Pass. Specification, edge cases and plan precede the code |
| II. Verification Is Evidence | Pass. Two new sources, `meteor-rush` and `meteor-rush-server`, and the existing source `e2e` |
| III. Modular by Capability | **Needs amendment 2.0.0**, because the rules run in the separate Game Server. No shared package is added |
| IV. Server Authority | Pass. The client has no rule, and the module knows no value. Amendment 2.0.0 states this separation |
| V. Games Are Independent and Untrusted | **Needs amendment 2.0.0**, because the Game Server imports the module. The client stays an own build on an own origin and uses only the game protocol |
| VI. Strict and Explicit TypeScript | Pass. The Game Server checks each command and the client each view with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass with a stated limit. Everything but steering works with assistive technology, and the game says that it needs sight. Server rendering concerns the web application and not a game |

**The module and everything that needs it MUST NOT be implemented before the owner accepts amendment 2.0.0, ADR-0026 and ADR-0027.**

After the design, the result is the same.

## Design

Types and constants are in the [data model](./data-model.md), and the interfaces belong to others: the [module](../022-game-server/contracts/game-module.md), the
[play protocol](../022-game-server/contracts/play-protocol.md) and the [methods for games](../006-game-integration/contracts/game-protocol-methods.md).

### One step (FR-001 to FR-007, FR-011)

The module has `tickRate: 20`. `tick` calls these functions in this order, each with the state of the one before:

1. `step` grows by 1.
2. **Ship**: moves by at most 15 units towards the limited target.
3. **Fall**: each object moves by its `fall`. Objects below the field are removed.
4. **Waves**: in the steps 40, 80, … of the first interval, and in each further interval from its first step on, a wave appears. `nextPassage` becomes `passage`, the lanes outside of it are drawn without
   repetition, and a new `nextPassage` is drawn evenly from those at most 2 lanes away and inside of the field.
5. **Star**: in the steps 20, 120, … 2320 a star appears in a lane that is drawn evenly from the shared lanes. With passages `a` and `b` these are the lanes from `max(a, b)` to `min(a, b) + 2`, which are 1 to 3.
6. **Collect**: a star whose middle is less than 26 units from that of the ship is collected.
7. **Hit**: if `step > protectedUntil` and the middle of a meteor is less than 32 units away, the meteor with the lowest `id` is removed, one life is lost, and the protection lasts until `step + 20`. No second hit
   is possible in this step.
8. **End**: `status` is `completed` at step 2400, whatever `lives` is, and otherwise `defeated` with 0 lives.

An object moves at most 16 units in a step and is hit within 26 or more, so none can pass through the ship. All positions are multiples of one half and exact in floating point.

`onCommand` only sets `target`. The next step moves the ship, so the later of two commands within a step counts. The result therefore depends on the step and not on the clock. When the Game Server leaves out steps, the module
does not notice, and the run is slower.

### A way through (FR-003, SC-001)

One lane is shared by two successive passages. A ship that waits there is hit by neither wave: the middle of the next lane is 45 units away, and a hit needs less than 32. After a wave has passed, the
way to the next shared lane is at most 2 lanes long and inside of the next passage, so it takes 0.3 seconds and crosses no meteor. The height of the ship is free for at least 0.6 seconds between two waves, also where the speed changes. SC-001 checks this with a player that reads `passage` from the state, which no client can do.

### Score and what is left (FR-006, FR-008)

`score = 10 × floor(step / 20) + 50 × stars`. `reachable = score + 10 × (120 − floor(step / 20)) + 50 × (stars on the field that the ship can still reach + stars that did not appear yet)`. A star on the field counts if the
ship would touch it when it moves there at once, because nobody should pay for a score that is gone. The number of future stars follows from `step`, so this tells nothing about the random numbers.

### Continue (FR-009)

`status` allows a continue while `step ≤ 2200`. `continue` sets one life and the protection until `step + 40`, removes meteors, and keeps everything else. The Game Server decides whether it is offered, calls it at most once for each purchase, and does not
offer it in a demo.

### Only intents (FR-010)

The command schema has two forms. `z.number()` of Zod refuses infinite numbers, which `1e999` becomes in JSON. The view is built field by field and never by copying the state. A test compares the names in the view with a fixed list.

### Client

| Part | Does |
|---|---|
| `client-state.ts` | Turns each event of the SDK into the next state of the client. A pure function |
| `field.ts` | A Phaser scene of 360 by 640 with the scale mode `FIT`. Draws ship, meteors and stars between the two latest views, matched by `id` |
| `textures.ts` | Draws the original shapes: a dart for the ship, a rough round stone with craters, a star with five points. Two sets of colours, light and dark |
| `controls.ts` | Turns keys, pointer and loss of focus into commands |
| `status.ts` | Lives, seconds and score as text |
| `offers.ts`, `leaving.ts`, `result.ts` | Questions and results as elements above the field |
| `announcer.ts` | One `<output>` for each change that matters |
| `effects.ts` | Shaking, particles, background and blinking, or nothing with reduced motion |
| `sounds.ts`, `preferences.ts`, `texts/` | Sound, theme, language |

**Order at the start**: connect, wait for the preferences, load, show the controls as text, `play.ready`, then `play.started` and `play.state`. Without a page around it, or when the handshake fails, the client shows the explanation of FR-019. A view that does not fit the
schema leads to "Load the game again", and nothing more is sent. The run stays on the server.

**Controls (FR-012)**: `keydown` puts a direction on top of a list, `keyup` removes it, and the top one counts. A direction sends the target 0 or 360, an empty list a stop. Repeated events of a held key are ignored. The
pointer sends its position in units of the field, at most every 100 ms and always the last one. Keys send at once. All together the client keeps below 20 commands a second and lets the newest one win. `blur` empties the list and sends a
stop. The field has `touch-action: none`.

**Display (FR-013)**: in portrait the status is a line above the field, in landscape a column beside it. At 320 by 480 pixels the field gets 236 by 420, and at 480 by 320 it gets 180 by 320. Questions lie above the field and may scroll inside.

**Offer (FR-014)**: the event starts a countdown that decides nothing. "Continue" calls `purchase.request`, "End the run" calls `play.exit`, which makes the outcome a defeat. While an answer is open, both wait. The answers:

| Answer | Offer | Extra attempt |
|---|---|---|
| Completed | Closes with the next `play.state` | A new run begins with `play.started` |
| `cancelled` | "Nothing was bought". The purchase is gone, ending stays | The same |
| `expired` | "The time was over" | Can be asked again |
| `insufficient_balance` | "Not enough beads". Can be asked again while time is left | Can be asked again |
| `not_available`, `sign_in_required` | Explained, the purchase is gone | The same |
| `purchase_in_progress`, `unavailable`, unknown, no answer | "It did not work". Can be asked again | The same |

**Preferences (FR-015, FR-016)**: they set theme, language and motion at the root and in the scene. Sound uses Web Audio directly, which waits for the first input. An error of the audio system is ignored. With reduced motion a protected ship has an outline
instead of blinking. Otherwise it blinks twice a second.

**Announcements (FR-017)**: start, a rise of `hits` with the lives that are left, a pause, an offer and the result. After a reload the numbers of the first view are taken as known. The visible seconds are not announced.

**Leaving (FR-020)**: the button opens a question without stopping the run. Its focus starts on "Play on", and Escape has the same effect. `play.ended` closes it and shows the result.

### Failure behaviour

| Failure | Behaviour |
|---|---|
| The connection breaks | The page pauses the game. The client dims the field, says so with the time that is left, and sends nothing |
| The module throws or stops | Game-server ends the session as failed, and a paid one is refunded. The client shows the end without a score |
| PostgreSQL, Valkey or the Platform API is down | No effect on a running run. Its result waits in game-server |
| States arrive late | The client draws the last one until a new one comes, and then jumps to it |
| Files cannot be loaded | The page gives up after its time limit. Nothing was charged |

### Where the results of the edge cases come from

| Case | Produced by |
|---|---|
| The ship has 1 life and touches a star and a meteor in the same step | Order of the parts 6 and 7 of a step |
| Two meteors touch the ship with 3 lives in the same step | Part 7: one hit, then the protection |
| A meteor still touches the ship when its protection ends | Part 7 has no memory of earlier contacts |
| The last life is lost in step 2400 | Part 8: completed comes first |
| A continue is bought while 1 star is on the field | Continue: only meteors are removed |
| The last life is lost with 9.95 seconds of play left | `step` is 2201, above 2200 |
| A command has the target 1e999, the target left or an unknown kind | The schema of commands |
| The left key is pressed and released while the right key is held, The window loses the focus while the left key is held | List of directions in the controls |
| A continue is declined because the balance is too low | Table of answers |
| The browser refuses sound before the first input | Preferences: the sound waits |
| The tab is hidden for 5 seconds during a run | The server goes on, and the client keeps only the two latest views. After a break it starts from the latest one |
| The session ends because of a technical failure | State `failed` of the client |
| The game is opened without a page around it | State `no-page` of the client |
| The run ends while the game asks whether to leave | `play.ended` replaces every question |

### Reference players (FR-021)

`games/meteor-rush/server/src/reference-players.ts` has the player of the [data model](./data-model.md#reference-player). At each decision it looks at a view from some steps ago, gives each lane a cost for its distance, for
meteors that come near and for crossing one, and a bonus for a star, and steers to the cheapest. Its random numbers are separate from those of the run. Platform-quality runs it against the module for the simulation, and with the play protocol for the load
test, where it stays at or below 10 commands a second. The shared tests of game-server use the average one as `play`.

### Transition from today

The sandbox game stays. This game gets an entry in `infrastructure/games/local.json` with the capabilities `play`, `purchases` and `preferences`, and its origin in `TRUSTED_GAME_ORIGINS`. The definition for the catalog, for development in
`infrastructure/games/definitions.local.json` and for production in the content management, has the module
`meteor-rush` with the major version 1, the highest score 2400, the shortest duration 115 seconds, which is 5 less than a completed run because platform and game measure with different clocks, and keyboard, mouse and touch. In production the client is a static application at `meteor.knit-arcade.win`, a name that is
reserved already, and the module is released with the Game Server.

A change of the rules that alters scores raises the major version of the module, because rankings compare scores. Client and module are released separately while the major version stays: the Game Server first, then the client.

### Observability

The module writes no logs. Game-server counts sessions, refusals and failures of each game and measures the time from a command to its state. Performance, played time, stars and hits of each paid session are in the history of game-sessions, which
shows whether the difficulty is right. The client sends no error reports, because ADR-0014 only allows the SDK and the engine as dependencies.

### Assets

All are original and made during the implementation: the three shapes, the background and the icons as code or SVG, four short sounds that Web Audio calculates, and one picture for the catalog. No font is loaded.

## Test Strategy

| Layer | What is observed | Data, time and chance | Isolation |
|---|---|---|---|
| Unit, `games/meteor-rush/server` | Views, status and results after steps and commands | A written state for each rule through internal functions that the package does not export, or a fixed seed. Time is the number of steps | Each test has its own state |
| Property, the same suite | 1000 runs with random commands and continues, 1000 seeds with the player that knows the passages | `fast-check` prints seed and shortest failing sequence | No shared state |
| Shared tests of modules from game-server | Repeatability, size of the view, range of the result, continue | Seeds of the kit | Own file `module.test.ts` |
| Unit, `games/meteor-rush` | Commands after written events of keys and pointer, state after events of the SDK, texts | Clock as an argument | Pure functions, no browser |
| End to end with a stand-in page | Size, pictures, focus, announcements, offers, sound, and each message that the game sends | `tests/e2e/src/host-stand-in.ts` speaks the game protocol and sends written views. The clock of Playwright moves time | One page for each test |
| End to end alone | Demo with the real module: messages of the WebSocket show that the ship moves, until the result | A random seed. The test only relies on a result within 120 seconds. Without steering a run lasts about 20 seconds | Own process and ports, without web, API and stores |
| End to end on the platform | Demo through the real page. A paid session with a continue once game-sessions and wallet exist | Entry in the file of games, own account for each test | As in the existing suite |

FR-016 is observed with two pictures of the same written view, taken one second apart: with reduced motion they are equal. FR-013 compares the outlines of meteor and star drawn in one colour. SC-003 uses the keyboard and then the mouse in the project
`desktop`, and touch and then the keyboard in the project `phone`. FR-021 runs 1000 runs for each skill in the unit suite, which took a few seconds in the sketch.

## Project Structure

### Documentation (this feature)

```text
specs/018-meteor-rush/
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

There is no directory `contracts/`: the interfaces that this game uses belong to game-integration and game-server.

### Source Code (repository root)

```text
games/meteor-rush/
├── package.json             # @knit-arcade/meteor-rush, scripts dev, build, demo, test
├── index.html
├── vite.config.ts           # port 4101
├── vitest.config.ts         # source meteor-rush
├── src/
│   ├── main.ts              # connects and joins the parts
│   ├── client-state.ts
│   ├── field.ts, textures.ts, effects.ts
│   ├── controls.ts
│   ├── status.ts, announcer.ts
│   ├── offers.ts, result.ts, leaving.ts
│   ├── preferences.ts, sounds.ts
│   ├── texts/en.ts, texts/index.ts
│   └── style.css
└── server/
    ├── package.json         # @knit-arcade/meteor-rush-server, exports ., ./messages, ./reference-players
    ├── vitest.config.ts     # source meteor-rush-server
    └── src/
        ├── index.ts         # the module for the registry of the Game Server
        ├── messages.ts      # command and view, version of the module
        ├── state.ts         # state of a run and constants that several parts share
        ├── run.ts           # start, order of a step, and end
        ├── ship.ts, waves.ts, passage.ts, stars.ts, hits.ts
        ├── score.ts, continue.ts, view.ts
        └── reference-players.ts
tests/e2e/src/host-stand-in.ts # stand-in page, shared with the other games
tests/e2e/src/meteor-rush/   # browser tests
infrastructure/stacks/meteor-rush.yaml
```

**Structure Decision**: Client and module are two packages, because they are released with different applications and may share nothing but the messages. The rules are split by what they decide, so each requirement has one place for its tag.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Rules of a game in a second process, against III of version 1.0.0 | Decision of the owner, covered by the proposed amendment 2.0.0 | Rules in the client: every result could be invented |
| Import of a server module of a game by the Game Server, against V of version 1.0.0 | The same | A process for each game: more memory and deployments, see ADR-0026 |
| A stand-in page for the browser tests | Offers, pauses and failures have to happen at a chosen moment, before all other features exist | Only testing on the whole platform: slow, late and without control over the moment |

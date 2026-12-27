# Implementation Plan: Memory Grid

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

A server module with pure functions holds the cards, the limits and the score, and gives out a view without the closed cards. A small client without
a framework draws this view as a grid of buttons, announces each turn, and sends nothing but the number of the selected card. Both are packages
of this game. The first delivery is a demo that needs only the Game Server, the methods for games and an entry in the list of games.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26 for the module, and in the browser for the client

**Primary Dependencies**: `@knit-arcade/game-sdk` and Zod for the client, `packages/game-module` of game-server and Zod for the module. No
framework and no engine

**Storage**: N/A. An attempt lives in the memory of the Game Server. This feature has no table, no migration and no key in Valkey, so an empty
Valkey changes nothing here

**Testing**: Vitest beside the module and the client, `fast-check` for generated attempts, Playwright with axe in `tests/e2e`

**Target Platform**: Current browsers from a width of 320 pixels, in a sandboxed frame on an own origin. The module runs in a worker of the Game Server

**Project Type**: One game of the workspace, with a static client and a server module

**Performance Goals**: A command is handled by the module in less than 1 ms. A view is smaller than 2 KB. The client changes the board in the next frame
after a state

**Constraints**: At most 32 KB for a view, 8 KB for a command and 64 MB for the module, all set by game-server. No external request of the client
except for its own files

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [games](../../.specify/memory/stack.md#games),
[testing](../../.specify/memory/stack.md#testing), [production](../../.specify/memory/stack.md#production),
[quality](../../.specify/memory/stack.md#quality).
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

**Scale/Scope**: 40 attempts at the same time in the load model of platform-quality, about 20 selections a second together. One board, eight motifs, one language

## Constitution Check

Checked against version 1.0.0, which is in force. The server module needs the proposed amendment 2.0.0.

| Principle | Result |
|---|---|
| I. Specification First | Pass. Specification, edge cases and plan precede the code |
| II. Verification Is Evidence | Pass. Two new sources, `memory-grid` and `memory-grid-server`, and the existing source `e2e` |
| III. Modular by Capability | **Needs amendment 2.0.0**, because the rules run in the separate Game Server. No shared package is added |
| IV. Server Authority | Pass. The client has no rule, and the module knows no value. Amendment 2.0.0 states this separation |
| V. Games Are Independent and Untrusted | **Needs amendment 2.0.0**, because the Game Server imports the module. The client stays an own build, on an own origin, and uses only the game protocol |
| VI. Strict and Explicit TypeScript | Pass. The module checks each command and the client each view with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. Keyboard, small screen and screen reader are requirements. Server rendering concerns the web application and not a game |

**Until the owner accepts amendment 2.0.0 and ADR-0026 and ADR-0027, no task after the setup of the client may start.**

After the design, the result is the same.

## Design

### Interfaces that are used

| Interface | Owner | Used for |
|---|---|---|
| [Game module](../022-game-server/contracts/game-module.md) | game-server | `create`, `onCommand`, `tick`, `status`, `view`, `result`, `continue`, random numbers and shared tests |
| [Methods for games](../006-game-integration/contracts/game-protocol-methods.md) | game-integration | The groups `play`, `purchases`, `progress` and `preferences`. The game does not ask for `storage` |
| [Play protocol](../022-game-server/contracts/play-protocol.md) | game-server | Only seen by the page. The game never speaks it |

### Parts

| Part | Decides | Knows |
|---|---|---|
| Module, `games/memory-grid/server` | Order of the cards, turns, limits, score, whether a continue is possible | Seed, commands, steps of time. No player, price or mode |
| Messages, `games/memory-grid/server/src/messages.ts` | The form of a command and of a view | Nothing else. The only file that the client imports from the module |
| Client, `games/memory-grid` | Presentation, focus, announcements, sound | The last view, events of the page, preferences |

The forms are in [data-model.md](./data-model.md). They are private to this game: page and Game Server pass them on without understanding them.

### Dealing (FR-001)

The deck has the numbers 0 to 7 twice. It is shuffled once in `create`, with the algorithm of Fisher and Yates from the last card to the first. Each position
comes from `nextInt` of `packages/game-module`, which favours none. There are `16! / 2^8`, about 82 billion orders. The seed of the
[contract for modules](../022-game-server/contracts/game-module.md) has 128 bits, so each of them can be dealt.

### Turns (FR-002, FR-003)

`open` holds none, one or two cards. A command names a card from 1 to 16:

1. The card is open or found: answer `card_already_open` or `card_already_found`. A card outside of 1 to 16 does not pass the schema, and game-server refuses a command while the game does not run. The state stays the same object.
2. `open` holds two cards: they were a mismatch. Empty it.
3. Add the card. With one card in `open`, the turn goes on.
4. With two equal cards: mark both as found and empty `open`. If this was the eighth pair, the attempt is completed.
5. With two different cards: raise the mismatches by one and leave both in `open`. If the mismatches reach the allowance, the attempt is defeated and may be continued.

The client numbers its commands from 1 for each time it is loaded, and page and Game Server keep that order. Three fast selections therefore have the same effect as three slow ones.

### Time (FR-006)

The module has the `tickRate` 1. Step 180, with `elapsedMs` 180 000, ends the attempt as defeated without a continue. Every selection that is handled before this step counts, and none after it, so
the limit is exact without a clock in the module. Pauses and offers have no steps, as game-server guarantees. If the server is slow and leaves steps
out, the player gets more time and never less. One second is also the longest delay of the end.

### Limits and continue (FR-005, FR-007)

The allowance is `10 + 3 × continues`. A continue is only possible after a defeat by mismatches, where `status` has `continueAllowed: true`. It raises `continues` by one and sets the attempt to playing.
Everything else stays, including the two open cards, which the next selection closes. How many continues exist is not known here: the module says each time that one is possible. After a defeat by time, `continueAllowed` is false, and game-server ends the session at once.

### Score and result (FR-008, FR-009)

`score = 50 × pairs + (pairs = 8 ? 60 × max(0, 10 − mismatches) : 0)`. The performance is the same number. After a continue the mismatches are at least 10, so the bonus is
0 without a rule of its own. The module can give a score at every moment, so game-server also gets one when the player leaves, does not come back or reaches the time limit of the session. The outcome of those is
decided by game-server. The numbers for the history are `pairs`, `mismatches` and `playSeconds`.

### Secrecy (FR-004)

The view is built from nothing. For each card it adds the motif only if the card is in `open` or found, and a closed card is the same object for every position. The last turn names positions and never
motifs. The seed, the deck and a number of remaining possibilities are in no view, in no refusal and in no log. A test looks at the bytes of every message and not
only at its parsed form.

### Client

The client has one state, derived from the events of the SDK:

| Event | Shown |
|---|---|
| Before the handshake | "Connecting" |
| Handshake fails, or no page around the game | An explanation for players with the way to the platform. No board |
| Connected, before `play.started` and the first `play.state` | "Loading", without cards |
| `play.state` | Board and status from this view |
| `play.paused` | The last board, dimmed, not selectable, with the reason and the time that is left |
| `play.resumed`, then `play.state` | The board of the server |
| `play.continue_offered` | The offer above the board |
| `play.ended` with a score | The result, the final board, and the control for another attempt |
| `play.ended` with the outcome `failed`, as after the lost connection of a demo | The attempt is over. In demo mode with a control for a new one, otherwise with the hint that the page says what follows |
| `session.ended` | Nothing more. Sounds stop |

Preferences come by themselves after the handshake, and the list of progress is asked for then. Neither holds up the game. `play.ready` is sent as soon as the motifs are loaded.

A selection is sent at once and changes nothing on the screen, except for a pressed look of the card. The board changes with the next view only (FR-010). The client does not collect selections and does not repeat
them. A refusal with `not_playing` or `rate_limited` is ignored, because the next view shows what is true.

### Board and status (FR-011, FR-016)

16 `<button>` elements exist from the first view to the end and are changed in place, so that the focus stays. They are in an element with the role `grid`, with rows and
cells. One button has `tabindex="0"`, all others `-1`. Arrow keys, Home and End move it. A card that cannot be selected has `aria-disabled` and stays focusable. In a frame of 320 by 480 pixels a card has
68 pixels and the gaps 8, which leaves 24 pixels at the sides and more than 150 for status and controls. In landscape format the status moves beside the board. Offer, result and progress may scroll below
the board, but a running attempt never needs it. At 200 percent the layout is that of half the width, with cards of at least 56 pixels.

### Announcements (FR-017)

One `<output>` element gets one sentence for each change. The view has the number of the last turn, and the client announces a turn only once. After a reload or a return it takes the number of the first view as
known, and says the numbers of the status instead of an old turn. If a slow connection left views out, the last turn and the present numbers are announced. The time is announced when the remaining time of a view
passes 60, 30 and 10. The visible time is hidden from assistive technology while it changes, and can be read from the status on demand.

### Offer, result and purchases (FR-012, FR-013)

The offer shows a time that counts down from the value of the event. This is the only clock of the client, and it decides nothing. The control for the continue calls `purchase.request`, the other one `play.exit`. While
a purchase is being answered, both controls wait. The answers lead to:

| Answer | Text says | Control for a purchase |
|---|---|---|
| Completed | Nothing. The next event of the platform changes the view | gone |
| `cancelled` | Nothing was bought | gone, because the page would not ask again |
| `expired` | The time was over | gone for a continue, stays for an extra attempt |
| `insufficient_balance` | There are not enough beads | stays |
| `not_available` | This is not available any more | gone |
| `purchase_in_progress` | Another decision is open | stays |
| `sign_in_required` | An account is needed | gone |
| `unavailable`, unknown reason, no answer | It did not work. The page shows whether something was paid | stays, and is never used without the player |

An offer or a result that is over takes its controls with it. After a demo, the control for another attempt sends `play.ready` again. After a paid session this would start nothing.

### Progress and preferences (FR-014, FR-015)

`progress.list` is called after the handshake and `progress.updated` replaces the list. The area is a `<details>` element below the board on a phone and beside it on a wide screen. Guest, empty, failed and loaded are four
different contents. Preferences set attributes on the root element for theme and motion, and the language of the document. Texts are in a typed catalog, with English as its type and the fallback for each
missing text. Sounds are only played after the first selection, because browsers demand it, and an error of the audio system is ignored.

### Motifs (FR-018)

Eight SVG files are part of the build. Each has a filled outline of its own and lines inside. Its colours come from the theme, and the outline has a contrast of at least 3:1 to the card. The number of a motif leads to file and
name in one table, so a motif without a name does not compile.

### Failures

| Failure | Behaviour |
|---|---|
| A view does not fit the schema | The client says that the game has to be loaded again and sends nothing more. The attempt stays on the server |
| Client and module differ in their major version | Game-server refuses the connection with `version_mismatch`. The page explains it and offers to load again |
| The module fails | Game-server ends the session as failed, and paid ones are refunded. The client shows that the attempt is over |
| PostgreSQL or Valkey is down | No effect on a running attempt. Results wait in game-server |
| Files of the game cannot be loaded | The page gives up after its time limit. Nothing was charged |

### Edge cases and where their result is produced

| Case | Produced by |
|---|---|
| Cards 1, 2 and 3 are selected before the first answer arrives | Turns, steps 2 to 5, in the order of the commands |
| Card 6 is selected twice as the second card of a turn, Card 17 is requested | Turns, step 1 |
| Card 16 for the last pair is selected when 180 seconds are over | Time: step 180 was handled before |
| The second continue is used up by mismatch 16 | Limits: `10 + 3 × 2` |
| The last pair is found after 9 mismatches, The last pair is found after one continue and 12 mismatches | Formula of the score |
| The player leaves with 3 found pairs, The player ends the attempt with 5 found pairs while a continue is offered | Score of the module, outcome of game-server |
| No quest and no achievement belongs to the game, The list of progress fails during an attempt | The four contents of the progress area |
| The platform sets the language de | Fallback of the catalog |
| The connection of a paid attempt returns after 20 seconds, The connection of a demo attempt is lost, The game is opened without a page of the platform | Table of events of the client |

### Reference players

`games/memory-grid/server/src/reference-players.ts` has a player for the module with three levels: it remembers each seen card until the next turn with a chance of 70, 80 or 90 percent, uses every
known pair, and otherwise opens unknown cards. Its random numbers come from a seed. Platform-quality uses it for the simulation and the load test. A calculation during the design with this model, 20 000 attempts for each level and
without the limit of time, gave medians of about 250, 520 and 640, and 520 for all three together. A player who never forgets reaches 736 on average. These are numbers of a sketch and no evidence. The simulation
of platform-quality decides.

Two consequences are known. A program with perfect memory earns more than it stakes, by about 10 percent. This belongs to the known weakness of the economy that programs can play. And a continue returns its price in beads only
after a defeat with at most one found pair, which is why the offer names the limit of 400.

### Transition from today

The sandbox game stays as it is. This game gets an entry in `infrastructure/games/local.json` with the capabilities `play`, `purchases`, `progress` and `preferences`, and its origin in
`TRUSTED_GAME_ORIGINS`. With the file alone it opens as a demo at `/play/memory-grid`. The complete definition for the catalog has these values: the module `memory-grid` with the main version 1, the highest score 1000,
the shortest duration 0 seconds because 16 lucky selections can take less than one second of play time, and keyboard, mouse and touch as ways of input.

A change of the rules that alters scores raises the main version of the module, because rankings compare them. A new version of the client is released without the module as long as the main version stays.

### Observability

The module writes no logs. Game-server counts sessions, refusals and failures of each game. The numbers of each result are in the history of game-sessions, so the distribution of performance, mismatches and play time can be read there.
The client sends no error reports, because ADR-0014 only allows the SDK as a dependency.

## Test Strategy

| Layer | What is observed | Data, time and chance | Isolation |
|---|---|---|---|
| Unit, `games/memory-grid/server` | Views and results after commands and steps | A fixed deck through an internal function that is not exported from the package, or a fixed seed. Time is the number of steps | Each test has its own state |
| Property, the same suite | Each generated attempt of commands, steps, continues and leaving | `fast-check` prints the seed and the shortest failing sequence | No shared state |
| Shared tests of modules from game-server | Repeatability, size of the view, range of the result, continue | Seeds of the kit | Own suite `module.test.ts` |
| Unit, `games/memory-grid` | Texts, announcements and the state of the client after events | Lists of events as data | Pure functions, no browser |
| End to end with stand-ins | Board, focus, announcements, size, sound, purchases, progress and every message that the game sends | A page of the test on the origin of the platform, in `tests/e2e/src/memory-grid/host-stand-in.ts`. It checks each message with the schemas of the game protocol and answers with written views, so every answer to a purchase can be tested without the parts of the platform behind it. The clock of Playwright moves the time of the offer | One browser context for each test |
| End to end alone | The demo with the real module, played by a program that reads the names of the cards | Any order of the cards. The program remembers everything, and in 100 000 calculated attempts of the design it never made more than 7 mismatches | An own process on own ports, without web, API and stores |
| End to end on the platform | Demo and paid session through the real page and the real Game Server | Entry in the file of games. A paid session needs game-sessions | Own account for each test |

FR-001 is tested with 64 000 orders from fixed seeds: each motif has to appear on each position with a frequency of 1/8, with a tolerance of five standard deviations. Fixed seeds make the test repeatable. FR-018 is tested by drawing each
motif in one colour and comparing the pictures in pairs. At least 10 percent of the pixels have to differ. Sound is observed through a replaced audio constructor of the browser.

## Project Structure

### Documentation (this feature)

```text
specs/019-memory-grid/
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
games/memory-grid/
├── package.json             # @knit-arcade/memory-grid, scripts dev, build, demo, test:unit
├── index.html
├── vite.config.ts           # port 4102
├── vitest.config.ts         # source memory-grid
├── src/
│   ├── main.ts              # connects and joins the parts
│   ├── client-state.ts      # events of the SDK to one state
│   ├── board.ts             # 16 buttons from the last view
│   ├── focus.ts             # keyboard
│   ├── interruption.ts      # pause, lost demo, missing page
│   ├── status.ts
│   ├── announcer.ts
│   ├── offer.ts
│   ├── result.ts
│   ├── purchases.ts
│   ├── progress.ts
│   ├── preferences.ts
│   ├── sounds.ts            # six sounds, made from tones in the browser
│   ├── motifs.ts
│   ├── motifs/              # eight drawings and the back
│   ├── texts/en.ts, texts/index.ts
│   └── style.css
└── server/
    ├── package.json         # @knit-arcade/memory-grid-server, exports ., ./messages, ./reference-players
    ├── vitest.config.ts     # source memory-grid-server
    └── src/
        ├── index.ts         # the module for the registry of the Game Server
        ├── messages.ts      # command and view, version of the module
        ├── deck.ts
        ├── turns.ts
        ├── limits.ts        # allowance
        ├── time.ts          # steps and their end
        ├── continue.ts
        ├── score.ts
        ├── result.ts
        ├── view.ts
        └── reference-players.ts
tests/e2e/src/memory-grid/   # browser tests, with views.ts for written views and host-stand-in.ts for the page
infrastructure/stacks/memory-grid.yaml
```

**Structure Decision**: Client and module are two packages, because they are released with different applications and may not share anything but the
messages. The rules are split by what they decide, so each requirement has one place for its tag.

## Complexity Tracking

| Deviation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Rules of a game in a second process, against III of version 1.0.0 | Decision of the owner, covered by the proposed amendment 2.0.0 | Rules in the client: every result could be invented |
| Import of a server module of a game by the Game Server, against V of version 1.0.0 | The same | A process for each game: more memory and deployments, see ADR-0026 |

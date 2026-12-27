# Implementation Plan: Game integration

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

The game protocol gets five groups of methods and events in version 1. `packages/game-host` gets a state machine that joins the frame, the Game Server and the platform, and
that also works without the web application. `packages/game-sdk` offers the functions to games. The play page of the web application adds the confirmation of purchases, the result and the HTTP requests.

## Technical Context

**Language/Version**: TypeScript 7 for the browser. Node.js 26 for tests

**Primary Dependencies**: Zod for messages, React and TanStack Router and Query for the play page. No new library

**Storage**: None. Demo documents live in the memory of the page. PostgreSQL is only reached through other features

**Testing**: Vitest beside the code and in `tests/contract`, Playwright in `tests/e2e`

**Target Platform**: Current browsers on phone and desktop. Tested in Chromium

**Project Type**: Packages and one page of the workspace

**Performance Goals**: 95 percent of messages relayed within 50 milliseconds

**Constraints**: The game is not trusted. No credential in the frame. Existing games of protocol version 1 keep working

**Stack and decisions**: [web](../../.specify/memory/stack.md#web), [games](../../.specify/memory/stack.md#games), [testing](../../.specify/memory/stack.md#testing),
[quality](../../.specify/memory/stack.md#quality).
Accepted: [ADR-0003](../../.specify/memory/adr/0003-render-the-web-application-with-tanstack-start.md),
[ADR-0007](../../.specify/memory/adr/0007-deliver-games-as-cross-origin-iframes.md),
[ADR-0008](../../.specify/memory/adr/0008-connect-games-through-a-versioned-postmessage-protocol.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0011](../../.specify/memory/adr/0011-enforce-architecture-with-fallow-and-quality-with-the-oxc.md),
[ADR-0013](../../.specify/memory/adr/0013-treat-every-game-as-untrusted-by-the-platform.md),
[ADR-0014](../../.specify/memory/adr/0014-build-and-deploy-each-game-independently.md).
**Accepted by the owner on 2026-12-27, after this plan was written**:
[ADR-0026](../../.specify/memory/adr/0026-run-game-rules-in-one-separate-game-server-with-a-worker-for.md),
[ADR-0027](../../.specify/memory/adr/0027-relay-the-traffic-of-games-through-the-page-of-the-platform.md),
[ADR-0028](../../.specify/memory/adr/0028-authorize-game-sessions-with-signed-tickets-and-settle-them.md),
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md).

**Scale/Scope**: 7 methods, 9 events, 5 capabilities, 1 page

## Constitution Check

Checked against version 1.0.0, which was in force until 2026-12-27. Version 2.0.0 is in force since then.

| Principle | Result |
|---|---|
| I. Specification First | Pass. FR-020 of the foundation is raised to a new revision before the code gives a game more than today |
| II. Verification Is Evidence | Pass. The tests belong to the existing sources `contract`, `unit` and `e2e` |
| III. Modular by Capability | Pass for this feature: it adds no process. The Game Server that it talks to needs version 2.0.0 |
| IV. Server Authority | Pass. The page passes intents on, and accepts no result from a game |
| V. Games Are Independent and Untrusted | Pass. Same checks of origin, window and shape. No credential, only granted groups. The platform imports no game |
| VI. Strict and Explicit TypeScript | Pass. Each payload in both directions has a schema |
| VII. Accessible, Server-Rendered Interfaces | Pass. The frame of the page and the reasons are rendered on the server. A session needs scripts. TanStack Query owns balance, quests and achievements |

Checked again after the design: no change.

## Design

### Parts

| Part | Task |
|---|---|
| `packages/game-protocol` | Schemas of all payloads, capabilities, codes, and the rules for a saved document |
| `packages/game-sdk` | `connection.play`, `.purchases`, `.storage`, `.progress`, `.preferences`. A group that was not granted is `undefined` |
| `packages/game-host`: `connection.ts` | Checks sender, size, shape, capability, and sends asynchronous answers |
| `packages/game-host`: `play-client.ts` | WebSocket to the Game Server with the play protocol: hello, numbers of commands, ping, reconnection |
| `packages/game-host`: `play-session.ts` | State machine of one frame session |
| `packages/game-host`: `purchases.ts` | Rules of a purchase, without its appearance |
| `packages/game-host`: `demo-storage.ts` | One document in memory |
| `apps/web/src/features/play` | Page, confirmation, leaving, result, HTTP requests, preferences |

`game-host` gets two interfaces from its user: `PlatformServices` (start, ticket, continue, state of the session, load, save, progress) and `PlayerDialogs` (confirm a purchase, show a reason). The
standalone page of the Game Server passes none of them, and then only demo mode is possible.

### States of a frame session

| State | Leaves it | Next |
|---|---|---|
| `loading` | Handshake with `play` | `preparing` |
| `preparing` | `play.ready`, or 60 seconds | `starting`, or `closed` with a reason |
| `starting` | Welcome of the Game Server, or a refusal | `active`, or `idle` with a reason |
| `active` | Lost connection, defeat with an offer, end | `paused`, `offered`, `ended` |
| `paused` | Connection is back, or the time is used up | `active` or `offered`, or `ended` |
| `offered` | Paid continue, or the time is used up | `active`, or `ended` |
| `ended` | Extra attempt, another demo | `starting` |
| `idle` | Another choice of the visitor | `starting` |
| any | Closing, takeover | `closed` |

`play.command` is only accepted in `active` (case "A command during a pause"). A second `play.ready` in `starting` does nothing, and in `active`, `paused` and `offered` it repeats `play.started` with
`resumed: true` and the last state (cases "The game reports a second time that it is ready" and "The game reloads in its frame during a session"). The last `view` is kept for this.
A game without the capability `play` stays in `loading` and `connected` as today, so the sandbox of the foundation does not change.

### Opening the play page

`/play/{gameId}` gets a `LaunchChoice` from the state of the browser history, never from the address:

| Field | Rule |
|---|---|
| `mode` | `demo` or `paid` |
| `stake`, `tournamentId` | Only with `paid`. The tournament is optional |
| `operationKey` | UUID, made by the launch panel when the visitor confirms. It is the `Idempotency-Key` of the start |

1. Validate the state with Zod. An invalid one counts as missing.
2. For a player who did not choose the demo, ask for the open paid session. If it belongs to this game, resume it, also with another stake in the choice and also if the game is hidden. The manifest for the frame then comes with the open session, because the catalog
   gives none for a withdrawn game.
3. Without a choice and without an open session, look at where the game comes from. If the catalog offers it, replace the address with `/games/{gameId}` (case "A link to the play page is opened without a choice").
   If it is only in the file with manifests, go on with `mode: demo` (case "A game from the file is opened without a choice"). A game without the capability `play` opens as today.
4. Open the frame. After `play.ready`: a demo connects to the Game Server at once. A paid one sends `POST /v1/game-sessions` with the key, gets the session with its ticket, and connects.

A reload keeps the state and the key, so the platform returns the same session, with a new ticket as long as it is open. If that one has ended, the page shows its result and charges nothing. The panels of the catalog and of tournaments build the
choice with the schema in `apps/web/src/features/play/launch-choice.ts`.

### Messages from a game

In this order: window and origin, size, shape, version, capability, payload, state, rate. The size is the length in UTF-8 of `JSON.stringify` of the message. For `storage.save` the document is measured
alone with the rule of saved games, and the rest against 65 536 bytes. A value that JSON cannot represent is `invalid_message`. The rate is a sliding window of the instants of the last 30 accepted commands; the 31st
within 1000 milliseconds is refused before it gets a number (cases "The 31st command within one second" and "A message of 65 537 bytes").

Each handshake starts a new epoch. Answers and events of an older epoch are dropped, because they belong to a document that is gone.

### Connection to the Game Server

`play-client.ts` numbers commands from 1 for each session and keeps the pairs of its number and the `seq` of the game until the server has handled them. A connection that closes, or is silent for 20 seconds, is lost. The client then gets a
resume ticket and connects at once, and again after 1, 2, 4 and then every 5 seconds, while the time of the pause is left. The full state that follows has the last handled number; the client continues from it and forgets commands that were not handled. Nothing is
sent twice. An `ack` or a refusal of the server without a new state becomes `play.command_handled`. If the answer with the resume ticket also has a `continueTicket`, a continue was paid and not applied. The client then sends `continue` with it right after a `welcome` with the phase `awaiting_continue`,
without a dialog (case "The page is loaded again after a continue was paid and before it was applied"). In another phase it sends nothing. The message that another connection has replaced this one closes the frame with an explanation (case "The same session is opened in another tab"). A demo is not resumed: the page ends it with `failed` and offers another one.

| Last message of the Game Server | Page |
|---|---|
| `ended` | Result |
| `replaced` | Closes the frame and says that the game goes on elsewhere |
| `ticket_expired`, `ticket_invalid`, `ticket_used` | Once more with a new ticket, for a start within 60 seconds after the charge |
| `unavailable` | The start was not confirmed. See below |
| `server_full`, `demo_limit`, `game_unavailable` | Reason, and a control to try again. A paid session that has not started is cancelled when the player gives up |
| `version_mismatch`, `unknown_game` | Asks to load the page again. A paid session is cancelled |
| `failed`, `shutdown`, `unknown_session`, `session_closed` | End `failed`, and then the final state of the session from the platform |

After `unavailable` the state stays `starting`. The page gets a new ticket at once, and after each further `unavailable` after 1, 2, 4 and then every 5 seconds, until 60 seconds after the first one. The ticket has the purpose `start`, or `resume` if the platform had
already accepted the start. The page does not look at the purpose and sends both in the same `hello`. The game then begins with `resumed: false`, and `play.started` always takes this value from `welcome`, never from the kind of the ticket
(case "The start of a charged session is not confirmed at first"). After the 60 seconds the page cancels the session. If the platform answers `not_cancellable`, the page reads it until the refund, as under Result.

### Purchases

1. Refuse at once: demo or no sign-in, another confirmation open, occasion already refused, wrong state.
2. Read the balance and the price. The price of a continue is in the offer of the session, and that of an extra attempt is its stake. Neither comes from the game.
3. Open the dialog. It ignores clicks, taps and keys during its first 500 milliseconds, also for refusing, and shows its buttons as not ready in that time. The focus starts on refusing. Escape refuses. The frame is hidden, so that the game cannot take the focus.
   An open dialog closes by itself at the end of the offer or after 60 seconds.
4. After the confirmation, send the request with a new key. Without an answer, repeat it with the same key after 1, 2 and 4 seconds, each with a limit of 5 seconds, and at most until 85 seconds after the request of the game
   (case "The answer to a confirmed purchase is lost"). If it stays unknown, the answer is `unavailable`, and the page reads the session again and shows what was charged. The feature game-sessions returns a
   continue that was paid and not applied.
5. For a continue, send its ticket to the Game Server. For an extra attempt, the request names the ended session, and the new one starts in the same frame.

An extra attempt waits until the earlier session is settled, for at most 10 seconds, because an account has only one open session. The time limit of the confirmation begins after that.
A refused occasion is remembered for the offered continue or the ended session.

| Answer of the platform | Reason for the game |
|---|---|
| `insufficient_balance` | `insufficient_balance` |
| `sign_in_required`, `account_blocked` | `sign_in_required`, `not_available` |
| `game_not_available`, `tournament_not_available`, `attempt_not_available`, `session_open`, `arena_full`, `rate_limited`, `part_closed`, `no_offer`, `session_closed` | `not_available` |
| 5xx, no answer | `unavailable` |

### Leaving

The control outside of the frame asks first in a paid session that is `active`, `paused` or `offered`. The same question blocks a navigation inside of the platform. For closing the browser there is only the warning of the browser. After a yes, the page sends the exit
and shows the result. In `offered` the outcome is `defeated` (case "The player leaves while a continue is offered"). In `paused` the exit is kept and sent right after the next `welcome`; without one, the time of the pause ends the session. If no end arrives within 3 seconds, it closes the frame anyway, and the feature game-sessions settles after its own time limit.

### Result

`result-panel.tsx` composes parts that their owners build. Each part exports its component and its query, gets its data by props, and never asks by itself:

| Part | Feature | Data |
|---|---|---|
| `SessionResult` | game-sessions | Numbers of the game at once, then the final session with its value or refund |
| `SessionProgress` | progression | The XP in `effects` of the settled session |
| `QuestNews` | daily-quests | [`/v1/quests?gameSessionId=…`](../013-daily-quests/contracts/http-api.md) |
| `AchievementNews` | achievements | [`/v1/achievements?gameSessionId=…`](../012-achievements/contracts/http-api.md) |

After `play.ended`, `SessionResult` shows outcome, score and performance at once. For a paid session the page reads the session every 500 milliseconds for 10 seconds and then every 5 seconds until it is settled or refunded, as the
[contract of game sessions](../007-game-sessions/contracts/http-api.md#waiting-for-the-end) says. A refund after the loss of the Game Server takes up to 75 seconds, so the page stops only after 90 seconds and then says that the value will be in
the history (case "The Game Server is lost and the refund arrives after 75 seconds").

From the settlement on, `result-schedule.ts` reads the news of quests and achievements together after 1, 2, 4, 6 and 9 seconds. Nothing else on this page asks for them. Each part announces its own news, once for each entry, and the panel announces nothing.
With each step the page also reads the lists for the game, and sends `progress.updated` if they differ from the last ones, so within the 10 seconds of FR-016. A refund and a demo have no news. The balance in the header is read again.

### Focus

Opening a frame, a start and a resume leave the focus where it is. The visitor enters the game with a click, a tap or the Tab key. Before the page removes a frame, it checks whether the frame is `document.activeElement`. If so, the heading of the message or panel in its
place gets the focus, with `tabindex="-1"` (case "The frame disappears while the focus is inside of it"). A focus elsewhere on the page stays. After a confirmation the focus returns to the frame if it was there before the dialog, as the app shell does for every dialog.
Keys inside of the frame, also Escape, belong to the game: the browser does not pass them on, and the protocol has no message for them.

### Data for the game

Outgoing payloads are built by parsing with the schema of the message, which drops every unknown field. This is how a balance in an answer of the platform never reaches a game (case "An answer of the platform contains a balance").
The view is the exception: it is opaque, and the Game Server that makes it knows no player.

| Function | Source |
|---|---|
| Load and save | `/v1/game-storage/{gameId}` with the identifier of the opened frame. Conflict 409 becomes a result |
| Progress | `/v1/quests` and `/v1/achievements`, both with the `locale` of the page, narrowed to entries that this game can advance. The page fills numbers and the title of the game into the text of a quest |
| Preferences | The provider of the app shell. The theme `system` is resolved to light or dark, reduced motion joins the setting and the device |

### Failures

| Failure | Behaviour |
|---|---|
| Platform API down before the start | Reason and retry with the same key. Demo still possible |
| Platform API down during a session | The game goes on. Storage and progress answer `unavailable` |
| Sign-in session ended | Storage, progress and purchases answer `sign_in_required`. The running session goes on, but cannot be resumed without signing in |
| Game Server down | Paused, then the end `failed`. The refund belongs to the feature game-sessions |
| Valkey empty or down | No effect. This feature uses none |
| Game sends nonsense | An error for each message, and the connection stays |

### Transition

Additions only: a deployed game without the new capabilities gets the same answers as before. `capabilitySchema` accepts the new names, and the catalog decides which game may use them. The page is released before the first game that needs a group. FR-020 of the
foundation gets a new revision with this proposed text, before the code of this feature:

> The platform MUST NOT give a game anything but the address of the platform's origin, the protocol version, the session identifier, the granted capabilities, and the data that a function of a granted capability defines. It MUST NOT give a game a credential or
> data that identifies the player.

### Observability

The page reports unexpected errors as today, with the identifier of the game and the state, never with a command, a view, a document or a ticket. Refused messages are counted for each frame session and written once to the console at the end, as a help
for developers of games.

## Test Strategy

| Layer | Observed | Data, time and isolation |
|---|---|---|
| Unit, `packages/game-protocol`, `packages/game-host` | Schemas, sliding window, size of a message, numbers of commands | Fixed examples of the contract. The clock is an argument |
| Contract, `tests/contract` | What the SDK and the page exchange, and which requests reach the stand-ins for platform and Game Server | Fake windows as today, one pair for each test. Fake timers of Vitest |
| End to end, `tests/e2e` | Frame, focus, dialog, leaving, link, reload, takeover, demo, accessibility, speed | The sandbox as a game. HTTP and WebSocket are answered by the test, so no Game Server is needed. A new browser context for each test. The clock of Playwright for limits |

Each case of [edges.md](./edges.md) has the test that [scenarios.md](./scenarios.md) names. The connection with the real Game Server is tested by the features of the three games.
Not tested automatically: whether a game obeys the sound setting, and other browsers than Chromium.

## Project Structure

### Documentation (this feature)

```text
specs/006-game-integration/
├── plan.md
├── research.md
├── quickstart.md
├── contracts/game-protocol-methods.md
├── edges.md
├── scenarios.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/game-protocol/src/     # capabilities.ts, functions.ts, saved-document.ts
packages/game-host/src/         # connection.ts, message-limits.ts, play-client.ts, play-session.ts, purchases.ts, demo-storage.ts, services.ts
packages/game-sdk/src/          # connect.ts, functions.ts
apps/game-sandbox/src/          # functions.ts: a game that uses every function
apps/web/src/features/play/     # play-page.tsx, launch-choice.ts, platform-services.ts, purchase-dialog.tsx, leave-dialog.tsx, result-panel.tsx, result-schedule.ts, preferences.ts, progress.ts
apps/web/src/routes/play.$gameId.tsx
tests/contract/src/             # play.test.ts, leaving.test.ts, purchases.test.ts, player-data.test.ts, play-stand-ins.ts
tests/e2e/src/                  # play.spec.ts, play-focus.spec.ts, purchases.spec.ts, play-stand-ins.ts
```

**Structure Decision**: The rules live in the existing packages for the two ends of the protocol. Only what needs React, routing or HTTP is in the web application. `packages/play-protocol` belongs to the feature game-server, and `game-host` may import it.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | | |

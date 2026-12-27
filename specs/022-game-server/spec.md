# Feature Specification: Game Server

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: In implementation. Review by a person is open

**Not implemented yet**: FR-001, FR-019, FR-020

**Input**: The brief of the owner: one separate Game Server runs the rules of all games, with a module for each game, and each game can also
be played alone in a demo mode with its own Game Server.

## Goal and Scope

The Game Server runs the rules of every game and decides each result. The browser only sends what the player wants to do and shows what the
server answers. A changed game client can therefore not change a result, and a broken game cannot stop another one.

**In scope**: admission of connections, running the modules of the games, commands and states, game time, lost connections, the end of a game
session, reports to the Platform API, isolation of the games, capacity, shutdown, and the standalone demo of a single game.

**Out of scope**, with the feature that owns it:

| Subject | Owner |
|---|---|
| Stakes, price and number of continues, tickets, lease, refund, value of a result, limits of time for a paid session | Game sessions (007) |
| Functions that a game sees, and the page that passes on its messages | Game integration (006) |
| Which games are offered, and which version of a module is accepted | Game catalog (005) |
| Rules, score and performance of each game | Meteor Rush (018), Memory Grid (019), Dungeon Run (020) |
| Saved documents of games | Game storage (017) |
| Load tests, limits of latency, simulation of players | Platform quality (028) |

**Actors**: a guest or a player with a game open, the developer of a game, an operator, and the Platform API as the receiver of reports.

## Clarifications

### Session 2026-12-27

- Q: Can a demo session be resumed after the connection was lost? → A: No. It ends, and the guest starts a new one. It has no value to protect, and its place becomes free at once. (decided by the design, delegated by the owner)
- Q: Are continues possible in a demo session? → A: No. Nobody can pay there, so a defeat ends the demo. (decided by the design, delegated by the owner)
- Q: When does a paid game begin, if the Platform API does not answer? → A: Not at all. The game begins only after the start is confirmed. (decided by the design, delegated by the owner)
- Q: What happens when the start is confirmed too late, or after the page has gone? → A: No game is created without a page that waits for it. The player can come back with a new ticket within 60 seconds. Otherwise the lease expires and the stake is refunded, because the player never saw the game. (decided by the design, delegated by the owner)
- Q: What happens to game time during a lost connection and during the offer of a continue? → A: It stands still. The limit for the whole session goes on. (decided by the design, delegated by the owner)
- Q: How does each module run? → A: In a worker of its own that can be ended from outside at any time, whatever its code does. (decided by the design, delegated by the owner)
- Q: What is the outcome when the time limit of the session is reached? → A: `abandoned` with the score reached so far, or `defeated` if a continue was on offer. (decided by the design, delegated by the owner)
- Q: Who decides whether a continue is offered? → A: The module says whether one makes sense, and the Platform API confirms the offer. Without a confirmation within 10 seconds, the session ends as `defeated`. (decided by the design, delegated by the owner)
- Q: What happens when the Platform API refuses a result as implausible? → A: The session is reported as failed and refunded. The player has already seen the result of the game, and the page then shows the refund. (decided by the design, delegated by the owner)
- Q: Does an error in one game session end the other sessions of the same game? → A: Only if the module stops, does not answer or exceeds its memory. An error that belongs to one session ends only that session. (decided by the design, delegated by the owner)
- Q: Does a release of the Game Server wait for open sessions? → A: No. They end as a technical failure and are refunded. Waiting could take as long as the longest session. (decided by the design, delegated by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Play by rules that nobody can change (Priority: P1)

A player starts a paid session. Their inputs go to the server, the server answers with the new state, and at the end it decides the result.

**Why this priority**: Every value of the platform rests on results that can be trusted.

**Independent Test**: Run a small test game with a stand-in for the Platform API, play it once honestly and once with forged messages, and compare
the results.

**Acceptance Scenarios**:

1. **Given** a valid ticket to start, **When** the page connects, **Then** the start is reported, and the player gets the first state.
2. **Given** a running game, **When** the player sends an allowed command, **Then** the server applies it and sends the new state.
3. **Given** a running game, **When** a changed client claims a score, **Then** the score does not change.
4. **Given** a running game, **When** its rules say that it is over, **Then** the player sees the result, and the Platform API gets exactly one result.
5. **Given** a ticket that was used, changed or has expired, **When** the page connects with it, **Then** no game starts.

---

### User Story 2 - Try a game without an account (Priority: P1)

A guest plays the same game by the same rules, and nothing about it is stored.

**Why this priority**: It is how every new visitor meets the arcade, and it needs no other feature.

**Independent Test**: Switch the Platform API off and play a demo to its end.

**Acceptance Scenarios**:

1. **Given** no account, **When** a guest starts a demo, **Then** the game runs by the same rules as a paid one.
2. **Given** a demo that ended, **When** the traffic of the Platform API is inspected, **Then** there is no request about it.
3. **Given** 30 running demo sessions, **When** another guest starts one, **Then** it is refused with a reason, and paid sessions still start.

---

### User Story 3 - Keep the game through a short interruption (Priority: P1)

A player on a phone loses the network for a moment and goes on with the same game.

**Why this priority**: Phones change networks all the time, and the player has paid.

**Independent Test**: Cut the connection in the middle of a game, connect again with a ticket to resume, and compare the state before and after.

**Acceptance Scenarios**:

1. **Given** a running paid session, **When** the connection is lost, **Then** the game pauses and its state does not change.
2. **Given** a paused session, **When** the player returns in time, **Then** they get the full state and the game goes on.
3. **Given** a paused session, **When** the allowed time for interruptions is used up, **Then** the session ends as `abandoned` with its score.
4. **Given** a session in one tab, **When** the player resumes it in another, **Then** the first tab is told and disconnected.

---

### User Story 4 - Go on after a defeat (Priority: P2)

A defeated player buys a continue and plays on in the same session.

**Why this priority**: It is part of the economy, but a game is complete without it.

**Independent Test**: Lose in the test game, deliver a ticket for a continue, and check the state and the reported number of continues.

**Acceptance Scenarios**:

1. **Given** a paid session and a defeat that can be continued, **When** it happens, **Then** the player gets an offer and the game waits.
2. **Given** an offer, **When** a valid ticket for the continue arrives, **Then** the game goes on once, and the result names it as applied.
3. **Given** an offer, **When** its time ends without a ticket, **Then** the session ends as `defeated`.

---

### User Story 5 - Survive a broken game (Priority: P1)

One game has a defect. Players of the other games do not notice, and the players of the broken one get their beads back.

**Why this priority**: All games share one server, so that one defect could otherwise stop the arcade.

**Independent Test**: Run two test games, let one fail in each possible way, and watch the sessions of the other.

**Acceptance Scenarios**:

1. **Given** sessions of two games, **When** the module of one stops, **Then** its sessions are reported as failed, and the others go on.
2. **Given** a module that hangs, **When** 2 seconds have passed, **Then** it is stopped, and the game becomes available again later.
3. **Given** open sessions, **When** an operator stops the server, **Then** each paid one is reported as failed before the server ends.

---

### User Story 6 - Develop and show one game alone (Priority: P2)

A developer starts one game with one command and plays it without the platform, a database or another game.

**Why this priority**: The independence of games is a principle, and it makes developing one fast.

**Independent Test**: Start the standalone demo on a computer without running services of the platform, and play to the end.

**Acceptance Scenarios**:

1. **Given** only the installed repository, **When** the developer starts a game alone, **Then** it is playable in the browser.
2. **Given** a new game, **When** its module breaks the common contract, **Then** the shared tests fail and name the broken rule.

---

### Edge Cases

- The connection comes from an unknown origin or has none: refused before a message is read (FR-004).
- Nothing is sent after connecting: the connection is closed after 5 seconds (FR-004).
- The client of a game is older than its module: refused with the advice to load the page again (FR-004).
- The same ticket arrives twice at the same time: one connection is admitted, the other is refused (FR-005).
- The Platform API does not confirm the start in 10 seconds: no game starts, and the player can try again (FR-005).
- The Platform API confirms the start after 11 seconds, or after the browser has gone: no game is created. A new ticket within 60 seconds starts it, otherwise the stake is refunded (FR-005).
- The connection is lost after the game was created and before the first state arrives: the session is paused like after any lost connection (FR-011).
- A command arrives twice: it is applied once (FR-007).
- A command number is missing: nothing is applied, and the client gets the full state (FR-007).
- A command arrives while the game is paused, waits for a continue, or has ended: it is refused and changes nothing (FR-007).
- 31 commands arrive within one second: 30 are handled, and one is refused (FR-008).
- A message is larger than 8 KB: the connection is closed, and the session is treated like after a lost connection (FR-008, FR-011).
- The client reads slowly: it gets only the newest state, and the memory of the server does not grow (FR-008).
- The server is full: the connection is refused, and running sessions are not affected (FR-009).
- The server is too slow for a moment: game time falls behind, and never jumps forward (FR-010).
- The connection is lost several times: all interruptions together count (FR-011).
- The connection is silent but not closed: it counts as lost after 20 seconds (FR-011).
- A session is resumed after the server restarted: the session is unknown, and the player is told that it will be refunded (FR-012).
- A session is resumed after its end: the player gets the result again (FR-012).
- The Platform API does not confirm an offer in 10 seconds: the player sees no offer, and the session ends as `defeated` (FR-013).
- The ticket for a continue arrives after the offer ended: it is refused, and the result does not count it (FR-013).
- The ticket for a continue arrives twice: the game goes on once (FR-013).
- The connection is lost during an offer: the offer goes on, and its time does not stand still (FR-013).
- The player leaves while a continue is on offer: the outcome is `defeated` (FR-014).
- The last command and the time limit happen at the same time: the first one to be handled decides, and there is one result (FR-014).
- The Platform API is down when a game ends: the player sees the result, and the report is repeated (FR-015).
- The session was refunded in the meantime: the report is refused for good, and the server drops the session (FR-015).
- The Platform API refuses a result as implausible: the server reports the session as failed (FR-015).
- The lease is refused, because the session is closed on the platform: the game ends without a result (FR-016).
- A module delivers a performance above 1000 or a fraction: the session fails, and no result is reported (FR-017).
- A module allocates memory without an end or runs in an endless loop: its worker is ended by force (FR-017).
- A module fails again after each start: the pauses between the starts grow, and other games run on (FR-017).
- The server is killed without a warning: nothing is reported, the lease expires, and the platform refunds (FR-016).
- The Platform API is down while the server stops: the server still ends in time, and the lease expires (FR-018).
- The settings are incomplete: the server does not start and names the setting (FR-020).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Separate server without knowledge of players

`req:game-server/fr-001#1`

One Game Server MUST run the modules of all games. It MUST be a separate application that is released without rebuilding or restarting the web application, the Platform API or a data service. It MUST have no access to the stores of the platform, and MUST neither receive nor store an account identifier, a nickname, an email address or a balance.

Needs: impl, test

#### FR-002: Results from the server only

`req:game-server/fr-002#1`

The state, the score, the performance and the outcome of a game session MUST come only from its module in the Game Server. A client MUST only be able to send commands that express an intent. It MUST only receive the view that the module releases for the player, and never the complete state or the random seed.

Needs: impl, test

#### FR-003: Repeatable modules

`req:game-server/fr-003#1`

A module MUST get its random seed and all progress of time from the Game Server. The same seed, commands and time steps MUST lead to the same views and the same result. Shared tests MUST check this, the size of the view, the range of the result and the behaviour of a continue, and every module of a game MUST pass them.

Needs: impl, test, test:game-server/fr-003-broken

#### FR-004: Admission of a connection

`req:game-server/fr-004#1`

The Game Server MUST only accept connections from the configured origins of the platform. The first message MUST arrive within 5 seconds and name the game, the version of its client, and a demo or a ticket. The server MUST refuse an unknown game and a client whose major version differs from that of the module, each with its own reason.

Needs: impl, test

#### FR-005: Start of a paid session

`req:game-server/fr-005#1`

A paid session MUST only start with a ticket of the Platform API that is authentic, not expired, not used before, and made for this game, this major version of its module and this purpose. The game MUST begin only after the Platform API confirmed the start. Without a confirmation within 10 seconds, the server MUST refuse the connection as unavailable. A confirmation that arrives when no connection waits for it MUST NOT create a game and MUST NOT lead to a sign of life. For 60 seconds after the latest attempt, a new ticket for this session to start or to resume MUST repeat the start and then begin the game. After that, the server MUST forget the session.

Needs: impl, test, test:game-server/fr-005-ticket, test:game-server/fr-005-unconfirmed, test:game-server/fr-005-twice, test:game-server/fr-005-late, req:game-sessions/fr-007#*, req:game-sessions/fr-008#*, req:game-sessions/fr-017#*

#### FR-006: Demo sessions

`req:game-server/fr-006#1`

A demo session MUST start without a ticket and MUST follow the same rules as a paid one, without continues. It MUST end when its connection is lost, and at the latest 900 seconds after its start. The Game Server MUST NOT report it to the Platform API, and MUST be able to run it while the Platform API is down.

Needs: impl, test

#### FR-007: Order of commands

`req:game-server/fr-007#1`

Commands of a session MUST be numbered by the client from 1 without gaps, and MUST be applied in this order, each at most once. A repeated number MUST change nothing and be answered with the last number that was handled. After a gap, the server MUST apply nothing and send the full state with the last number that was handled. While the game does not run, a command MUST be refused without an effect.

Needs: impl, test, test:game-server/fr-007-gap

#### FR-008: Limits for messages

`req:game-server/fr-008#1`

The Game Server MUST handle at most 30 commands of a session within one second, and MUST refuse further ones without an effect. A command that the module does not allow MUST be refused without an effect, and the number of every refused command counts as handled. A command above 4 KB MUST be refused in the same way. A message above 8 KB or without a valid form MUST close the connection. 1 KB is 1024 bytes. A view may have at most 32 KB, and for a slow receiver only the newest one MUST be kept.

Needs: impl, test, test:game-server/fr-008-slow

#### FR-009: Capacity

`req:game-server/fr-009#1`

The Game Server MUST hold at most 150 sessions at the same time. At most 30 of them may be demo sessions, and at most 5 demo sessions may come from one network address. A connection above a limit MUST be refused with the reason, before its start is reported, and MUST NOT affect a running session.

Needs: impl, test

#### FR-010: Game time

`req:game-server/fr-010#1`

The Game Server MUST advance the time of a game in steps of equal length, at the rate that its module names, with at most 20 steps in a second. Game time MUST stand still while a session is paused or waits for a continue. After a delay, at most 5 missed steps MUST be made up, and the rest MUST be left out.

Needs: impl, test, test:game-server/fr-010-late

#### FR-011: Lost connection

`req:game-server/fr-011#1`

A connection MUST count as lost when it closes, or when nothing arrived for 20 seconds. A paid session MUST then be paused with its state unchanged. When all interruptions of the session together reach the time that the game sessions feature allows, the session MUST end as `abandoned` with its present score.

Needs: impl, test, req:game-sessions/fr-016#*

#### FR-012: Resuming a session

`req:game-server/fr-012#1`

A valid ticket to resume MUST connect the player to the running session with its full state, and the game MUST go on. A connection that exists MUST be told that it was replaced and MUST be closed, so that a session has at most one. For a session that ended less than 5 minutes ago, the player MUST get its result. For an unknown session, the player MUST get a reason that differs from that of an invalid ticket.

Needs: impl, test, test:game-server/fr-012-replaced, test:game-server/fr-012-restart

#### FR-013: Continue after a defeat

`req:game-server/fr-013#1`

After a defeat, the Game Server MUST offer a continue if the session is a paid one, the module allows it, and the Platform API confirms the offer within 10 seconds. In every other case the session MUST end as `defeated`. A valid ticket for this continue MUST let the game go on exactly once and count it as applied. When the time of the offer ends without such a ticket, the session MUST end as `defeated`.

Needs: impl, test, test:game-server/fr-013-late, test:game-server/fr-013-lost, req:game-sessions/fr-010#*

#### FR-014: One end for each session

`req:game-server/fr-014#1`

A session MUST end exactly once, with the outcome `completed` or `defeated` by its rules, or `abandoned` when the player leaves or its time limit is reached. If a continue is on offer at that moment, the outcome MUST be `defeated`. The player MUST get the outcome, the score and the performance, and no later message may change them.

Needs: impl, test

#### FR-015: Report of a result

`req:game-server/fr-015#1`

The Game Server MUST report the result of each paid session with the outcome, score, performance, number of applied continues, duration in game time and the numbers that the module names. It MUST repeat the report with the same identifier until the Platform API accepts it or refuses it for good, for at most 15 minutes. If the Platform API refuses the content of a result, the server MUST report the session as failed. It MUST then remove the session, and a report that was given up MUST be logged as an error.

Needs: impl, test, test:game-server/fr-015-outage, test:game-server/fr-015-refused, req:game-sessions/fr-013#*, req:game-sessions/fr-018#*

#### FR-016: Sign of life

`req:game-server/fr-016#1`

The Game Server MUST renew the lease of each paid session, in the interval that the game sessions feature defines, from the beginning of the game until the result is accepted. It MUST also renew it at once when a session waits for an offer and when a continue was applied. When the Platform API answers that the session is closed, the server MUST end the game without a result and tell the player.

Needs: impl, test, test:game-server/fr-016-closed, req:game-sessions/fr-008#*

#### FR-017: Isolation of the games

`req:game-server/fr-017#1`

Each module MUST run in a worker of its own. A worker that stops, whose data exceeds 64 MB or that does not answer for 2 seconds MUST be ended, whatever its code does, and started again after 1, 2, 4, 8, 16 and then every 30 seconds. All its paid sessions without a result MUST be reported as failed with the cause, new ones MUST be refused until it runs, and sessions of other games MUST go on. An error or an invalid result that belongs to one session MUST only fail that session.

Needs: impl, test, test:game-server/fr-017-hang, test:game-server/fr-017-memory, test:game-server/fr-017-result, req:game-sessions/fr-017#*

#### FR-018: Orderly shutdown

`req:game-server/fr-018#1`

When the Game Server is asked to stop, it MUST refuse new connections at once, report every open paid session without a result as failed because of the shutdown, try once more to deliver waiting results, and tell the players. It MUST end within 10 seconds, also when the Platform API does not answer.

Needs: impl, test, test:game-server/fr-018-silent, req:game-sessions/fr-017#*

#### FR-019: Standalone demo

`req:game-server/fr-019#1`

One command MUST start a single game with its client, a Game Server with only its module, and a minimal page around it, on the computer of a developer. It MUST need neither the web application, the Platform API, a data service nor the internet, and MUST only offer demo sessions. Its page MUST NOT be part of a production release.

Needs: impl, test

#### FR-020: Health and numbers

`req:game-server/fr-020#1`

The Game Server MUST report that it is alive, and that it is ready once its settings are valid and at least one module runs. The Platform API being down MUST NOT make it unready. Once a minute it MUST log for each game the open sessions by mode, refusals by reason, failures, starts of the module, waiting reports, and the 95th percentile of the time from a command to its state. No log may contain a ticket, a credential, a seed or the content of a command.

Needs: impl, test

### Key Entities

- **Game module**: The rules of one game. It has the identifier of the game, a version, a rate of time steps, and the operations of the common
  contract.
- **Running session**: One game session in the memory of the Game Server. It has a mode, a state, the last handled command, the used time for
  interruptions and the applied continues. It is lost with the process.
- **Connection**: The link between one page and one running session. A session has none or one.
- **View**: The part of the state that the player may see.
- **Report**: A message to the Platform API about a start, a sign of life, a result or a failure.

A paid session is `starting`, `running`, `paused`, `awaiting continue` or `ended`. These are states of the Game Server. The state that decides
about value belongs to game sessions.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Forged clients gain nothing

`req:game-server/sc-001#1`

In 1000 generated sequences of valid, repeated, reordered, invalid and forged messages, the result always equals the one of the accepted commands alone.

Needs: test

#### SC-002: Failure stays in one game

`req:game-server/sc-002#1`

While the module of one game is stopped, made to hang and made to exceed its memory, no session of another game ends or waits longer than 1 second for a state.

Needs: test

#### SC-003: Quick return

`req:game-server/sc-003#1`

A player who connects again with a valid ticket has the full state within 1 second, with the server holding 150 sessions.

Needs: test

#### SC-004: Shutdown with full load

`req:game-server/sc-004#1`

With 120 open paid sessions, a shutdown delivers 120 reports of a failure and ends within 10 seconds, if the Platform API answers.

Needs: test

### Outcomes Checked by Hand

- **Start of a new game**: a developer who knows the repository creates a module that passes the shared tests, and plays it alone, within one
  working day.

## Assumptions

- The following values belong to game sessions and are only applied here: the life of a ticket, the interval and the length of the lease, the time
  for interruptions, the number of continues, the time of an offer, and the time limit of a paid session counted from the charge.
- The Platform API tells the Game Server at the confirmed start how much time the session has left. Differences between the two clocks then do
  not matter.
- The page tells a game that its demo ended with `failed` when the connection is lost, because no message of the server can arrive any more.
- Game sessions admits at most as many paid sessions as fit beside the largest number of demo sessions.
- One process on one server is enough for the planned number of players. A second instance is out of scope.
- Losing all running games with the process is accepted, because every paid one is refunded.
- Modules of games are part of the repository and are reviewed. The isolation protects against defects and not against malicious code.
- A program that plays instead of a person is not detected.
- The page of the platform passes on the messages between the game and the Game Server. The game itself has no connection to the server.

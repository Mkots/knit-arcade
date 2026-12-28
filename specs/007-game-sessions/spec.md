# Feature Specification: Game Sessions

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Implemented. Review by a person is open

**Input**: The brief of the owner: players choose a stake, the payout follows from stake and result, continues and extra attempts can be bought, a
confirmed technical failure is refunded automatically, and guests play the same games without rewards.

## Goal and Scope

A paid session is one attempt at a game that a player pays for. This feature decides when it may start, what it costs, how it ends, and that it
ends exactly once: either settled with a result, or refunded. The terms are those of the [foundations](../../docs/design/foundations.md#words).

**In scope**

- Starting a paid session, its charge, and the limits for starts
- Tickets that let a browser play a paid session on the Game Server
- Continues and extra attempts, with their price
- Reports of the Game Server: start, sign of life, defeat with an offer, result, failure
- Settlement, refund, and the events that tell other features about them
- The result of a session and the list of past sessions, as the player sees them

**Out of scope**

| Subject | Owner |
|---|---|
| Balances, ledger, refill | 008 wallet |
| Stitches, XP and tournament scores of a session, granted inside of the settlement | 009 loyalty, 011 progression, 021 tournaments |
| Which games are offered, and the page on which a session is started | 005 game catalog |
| Confirming a purchase that a game asks for, and the messages between game and page | 006 game integration |
| Running a game, its connection, pausing it, and demo sessions themselves | 022 game server |
| Converting a score to a performance | 018, 019, 020 |
| Quests and achievements that a session completes | 012 achievements, 013 daily quests, from the event of the settlement |
| The switch for new paid sessions | 023 content management |
| Views of sessions for administrators | 023 content management |

**Actors**: guest, player, Game Server. Administrators only read sessions, through 023.

## Lifecycle

| State | Meaning | Next states |
|---|---|---|
| `charged` | Paid, the Game Server has not started it yet | `active`, `refunded` |
| `active` | A game is running | `awaiting_continue`, `settled`, `refunded` |
| `awaiting_continue` | Defeated, and a continue is offered | `active`, `settled`, `refunded` |
| `settled` | Ended with a result. Final | none |
| `refunded` | Ended without a result, everything returned. Final | none |

A session is **open** in the first three states. All time limits below are measured by the clock of the platform.

## Clarifications

### Session 2026-12-27

- Q: What happens to a session when the game never starts? → A: It is refunded 120 seconds after the charge, or at once if the player cancels it before the start (decided by the design, delegated by the owner)
- Q: Which failures are technical, and therefore refunded? → A: Only three: no start in time, no sign of life of the Game Server, and a failure that the Game Server reports. A lost connection of the player is none of them (decided by the design, delegated by the owner)
- Q: What if a result arrives after the time limit, but before the refund? → A: The result counts. A limit only allows the refund, and whichever end is recorded first is final (decided by the design, delegated by the owner)
- Q: What if the platform itself was down and could not receive results? → A: After its return it waits 90 seconds for the reports of the Game Server before it refunds because of time (decided by the design, delegated by the owner)
- Q: Can a player continue a game shortly before the longest duration is reached? → A: An offer is only possible in the first 780 seconds, so that a continue always leaves time to play (decided by the design, delegated by the owner)
- Q: What does an extra attempt cost, and what does it copy? → A: It is a new session with the same game, stake and tournament for the full stake, without a discount (decided by the design, delegated by the owner)
- Q: How is an endless series of starts and cancellations limited? → A: 10 starts within 60 seconds for each account (decided by the design, delegated by the owner)
- Q: What happens to an implausible result? → A: It is refused and pays nothing. The Game Server then reports a failure, and the session is refunded (decided by the design, delegated by the owner)
- Q: What if the catalog changes while a session is running? → A: The session keeps the version, the rules and the limits of results that were in force at its charge (decided by the design, delegated by the owner)
- Q: What if an event is about many players? → A: Each consumer processes it separately for each player, so that one failure does not hold up the others (decided by the design, delegated by the owner)
- Q: Does a result change when the loyalty points are corrected later? → A: No. It shows the settlement, says that a difference can follow, and leads to the loyalty page (decided by the design, delegated by the owner)
- Q: Which instant do the events of a session carry as their cause? → A: The charge, because season, day and tournament follow from it. The instant of the end is part of the content (decided by the design, delegated by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Play for a stake and get the payout (Priority: P1)

A player chooses a stake, plays, and sees what the result returned.

**Why this priority**: It is the core of the arcade. All other value follows from settled sessions.

**Independent Test**: With a balance of 1000 and a stand-in for the Game Server, start a session, report a result and compare balance, session and result page.

**Acceptance Scenarios**:

1. **Given** a balance of 1000, **When** a player starts a game with a stake of 50, **Then** the balance is 950 and one session is `charged`.
2. **Given** this session is running, **When** the Game Server reports a performance of 720, **Then** the payout is 54, the balance is 1004 and the session is `settled`.
3. **Given** a balance of 40, **When** a player chooses a stake of 50, **Then** the start is refused, the balance stays 40 and no session exists.
4. **Given** a slow connection, **When** the browser repeats the same start three times, **Then** there is one session and one charge.
5. **Given** a settled session, **When** the player looks at its result, **Then** they see performance, spend, payout, stitches and XP.

---

### User Story 2 - Get the beads back after a failure (Priority: P1)

If the arcade fails, the player gets everything back without asking for it.

**Why this priority**: Without it, each failure costs a player something, and nobody would trust a stake.

**Independent Test**: Start a session, stop the reports of the Game Server, move the clock and compare the balance with the one before the start.

**Acceptance Scenarios**:

1. **Given** a running session with a stake of 100 and one continue of 50, **When** the Game Server gives no sign of life for 60 seconds, **Then** 150 beads are returned and the session is `refunded`.
2. **Given** a charged session, **When** no game starts within 120 seconds, **Then** the stake is returned.
3. **Given** a charged session, **When** the player cancels it, **Then** the stake is returned at once.
4. **Given** a refunded session, **When** its result arrives late, **Then** nothing is paid, and the late result is recorded.
5. **Given** a running session, **When** the player loses the connection and does not return, **Then** the session is settled with the score so far, and not refunded.

---

### User Story 3 - Play without an account (Priority: P2)

A guest tries a game in demo mode and leaves no trace.

**Why this priority**: It is how most people get to know the arcade, but it needs no part of the economy.

**Independent Test**: Play a demo session to its end and compare all records of the platform before and after.

**Acceptance Scenarios**:

1. **Given** a guest, **When** they start a game, **Then** they play in demo mode without a stake.
2. **Given** a finished demo session, **When** somebody looks at sessions, rankings and events, **Then** nothing about it is there.
3. **Given** a guest, **When** they ask for a paid session, **Then** they are asked to sign in and nothing is charged.

---

### User Story 4 - Go on after a defeat (Priority: P2)

A defeated player buys a continue, or pays for another attempt, without leaving the game.

**Why this priority**: It is a large part of the spend, but the arcade works without it.

**Independent Test**: Report a defeat, buy a continue with a stand-in for the Game Server, and settle with and without having applied it.

**Acceptance Scenarios**:

1. **Given** a defeat in a session with a stake of 20, **When** the player buys the offered continue within 30 seconds, **Then** 10 beads are charged and the same session goes on.
2. **Given** two bought continues, **When** the player is defeated again, **Then** no continue is offered, and the session is settled.
3. **Given** a bought continue that the game never applied, **When** the session is settled, **Then** its price is returned, and the spend does not contain it.
4. **Given** a settled session with a stake of 20 in a tournament, **When** the player buys an extra attempt, **Then** a new session with the same game, stake and tournament costs 20 beads.

---

### User Story 5 - Return to a game (Priority: P2)

A player who reloads the page, or changes from the phone to the computer, goes on with the open session.

**Why this priority**: Interruptions are normal on phones, and a stake is already paid.

**Independent Test**: Start a session, open the arcade in a second browser with the same account, and take the session over.

**Acceptance Scenarios**:

1. **Given** an open session, **When** the player opens its game again, **Then** they can go on with it, and nothing is charged.
2. **Given** an open session, **When** the player starts another paid one, **Then** the start is refused and leads to the open one.

---

### User Story 6 - Look at past sessions (Priority: P3)

A player checks what past sessions cost and returned.

**Why this priority**: It explains the balance, but nothing depends on it.

**Independent Test**: Create 45 sessions for one player and one for another, and read the list to its end.

**Acceptance Scenarios**:

1. **Given** 45 past sessions, **When** the player reads the list, **Then** there are pages with 20, 20 and 5, newest first.
2. **Given** 45 past sessions, **When** the player exports the account, **Then** the export contains all of them.
3. **Given** a session of somebody else, **When** a player asks for it, **Then** the answer is the same as for one that does not exist.

---

### Edge Cases

- A stake that is not offered, such as 30, 0 or −10: refused, nothing is charged (FR-001).
- The balance is exactly the stake: the start succeeds and leaves 0 (FR-001).
- A repeated start with the same key and another stake: refused as a conflict, nothing is charged (FR-002).
- A repeated start after its session has ended: the answer names the ended session, and no new one starts (FR-002).
- Two tabs start at the same instant with different keys: one session and one charge (FR-003).
- A game is withdrawn while a paid session is running: the session goes on and is settled. New starts are refused (FR-004, FR-015).
- An account is blocked during a session: the session is settled normally (FR-015).
- An administrator switches new paid sessions off: open ones go on to their end, and new starts are refused (FR-004).
- A tournament ends between the choice of the stake and the start: the start is refused before the charge (FR-004).
- 120 paid sessions are open: the next start is refused before the charge, and the player can play a demo session or try again later (FR-005).
- Two players start at the same instant while 119 sessions are open: one of them is refused (FR-005).
- Players start games while a tournament is being finalized, and one of them for this tournament: the others are not held up (FR-004).
- A player starts and cancels again and again: the eleventh start within 60 seconds is refused (FR-005).
- A ticket is used after 60 seconds: the Game Server refuses it, and the player gets a new one without a charge (FR-007).
- The Game Server cannot be reached after the charge: the player can cancel, otherwise the refund follows after 120 seconds (FR-009, FR-017).
- The player cancels at the instant when the game starts: either the session runs or it is refunded, never both (FR-009, FR-018).
- The balance is too small for a continue: refused, and the offer stays open until its time ends (FR-010).
- The Game Server renews a session between the purchase of a continue and the arrival of its ticket: the offer stays open for the ticket, and the game goes on (FR-010).
- The offer ends while the continue is being paid: either the purchase is refused, or it is paid and then returned with the settlement (FR-010, FR-011).
- The start is accepted, but the page is gone and no game begins: the player can still begin it with a new ticket within 60 seconds, otherwise the session is refunded (FR-017).
- The Game Server restarts: it has lost the games, and each session is refunded (FR-017).
- The platform is down when a game ends: the Game Server repeats its report, and the session is settled after the return (FR-017).
- The same result arrives twice: the second answer equals the first one, and nothing is paid again (FR-018).
- Result and refund meet at the same instant: the first recorded one is final (FR-018).
- The performance is 0: the session is settled with a payout of 0, and the spend still counts for stitches and XP (FR-014).
- One part of the settlement fails: nothing of it is stored, and the repeated report settles the session (FR-015).
- The player leaves while a continue is offered: the session is settled as `defeated` with its score (FR-016).
- A game does not end by itself: it is ended after 870 seconds with its score so far (FR-016).
- A session is charged at 23:59:59 on the last day of a month and settled in the next one: its event names the charge as the cause (FR-019).
- An event ends the platform each time a consumer handles it: each attempt is counted, and an alarm is raised after 10 (FR-019).
- The stitches of a session were provisional, because the last season was not closed yet: its page says so and does not change later (FR-020).
- A player deletes the account while a paid session is open: refused, and nothing is deleted (FR-021).
- A player has no past session: the list says so and leads to the games (FR-020).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Charge of the stake

`req:game-sessions/fr-001#1`

A player MUST be able to start a paid session with a stake of 10, 20, 50 or 100 beads. The system MUST debit exactly this stake and create the session together, or do neither. Any other stake, and a balance below the stake, MUST be refused without a change.

Needs: impl, test, test:game-sessions/fr-001-refused, test:game-sessions/fr-001-balance, req:wallet/fr-006#*

#### FR-002: Repeated start

`req:game-sessions/fr-002#1`

A repeated start with the same key and the same content MUST return the session of the first one, in its current state, without another charge. The same key with another game, stake or tournament MUST be refused without a change.

Needs: impl, test, test:game-sessions/fr-002-conflict

#### FR-003: One open paid session

`req:game-sessions/fr-003#1`

An account MUST NOT have more than one open paid session. Another start MUST be refused without a charge, and the answer MUST name the open session.

Needs: impl, test

#### FR-004: Conditions of a start

`req:game-sessions/fr-004#1`

A paid session MUST only start for a signed-in player whose account is not blocked, with a game that is published at this instant, and while no administrator has switched new paid sessions off. If a tournament is named, the player MUST have entered it, the game MUST belong to it, and it MUST be running. Each refusal MUST happen before the charge and name its reason.

Needs: impl, test, test:game-sessions/fr-004-tournament, test:game-sessions/fr-004-finalizing, test:game-sessions/fr-004-switch, req:player-identity/fr-019#*, req:game-catalog/fr-006#*, req:content-management/fr-018#*

#### FR-005: Limits of starts

`req:game-sessions/fr-005#1`

The platform MUST NOT have more than 120 open paid sessions at the same time, and an account MUST NOT start more than 10 paid sessions within 60 seconds. A start beyond a limit MUST be refused before the charge, with a reason that distinguishes both limits.

Needs: impl, test, test:game-sessions/fr-005-capacity

#### FR-006: Demo sessions leave no trace

`req:game-sessions/fr-006#1`

Guests and players MUST be able to play a demo session without a stake. A demo session MUST NOT create or change any record of the platform: no session, posting, event, progress or ranking. The game integration and game server features build the demo mode. This requirement therefore only needs a test, which proves that no trace is left.

Needs: test

#### FR-007: Tickets

`req:game-sessions/fr-007#1`

Only the player of an open paid session MUST be able to get a ticket for it, as often as needed and without a charge. A ticket MUST be valid for 60 seconds, for exactly one session, game and purpose (start, resume or continue). It MUST NOT be possible to forge or change one unnoticed, and it MUST NOT contain the account, nickname, balance or email address.

Needs: impl, test, test:game-sessions/fr-007-expired

#### FR-008: Start and sign of life

`req:game-sessions/fr-008#1`

The first report of a start MUST bind a charged session to the instance of the Game Server that sent it. Reports of any other instance MUST be refused. The start and each sign of life MUST keep the session alive for 60 seconds from their arrival, but never beyond 900 seconds after the charge.

Needs: impl, test

#### FR-009: Cancelling before the start

`req:game-sessions/fr-009#1`

A player MUST be able to cancel a paid session while it is `charged`, and MUST get the stake back at once. Cancelling in any other state MUST be refused without a change.

Needs: impl, test, test:game-sessions/fr-009-race

#### FR-010: Buying a continue

`req:game-sessions/fr-010#1`

After a defeat that the Game Server reported with an offer, a player MUST be able to buy one continue within 30 seconds for 50 % of the stake. A session MUST NOT have more than 2 bought continues, and an offer that is reported later than 780 seconds after the charge MUST be refused. A repeated purchase with the same key MUST NOT charge again, and a refused one MUST NOT change anything.

Needs: impl, test, test:game-sessions/fr-010-balance, test:game-sessions/fr-010-late, test:game-sessions/fr-010-renewal

#### FR-011: Continues that were not applied

`req:game-sessions/fr-011#1`

The settlement MUST return the price of each bought continue that the result does not list as applied. The spend MUST contain the stake and the applied continues only.

Needs: impl, test

#### FR-012: Extra attempt

`req:game-sessions/fr-012#1`

After the end of a paid session, its player MUST be able to buy an extra attempt. It MUST be a new paid session with the game, stake and tournament of the earlier one, for the full stake, under all conditions and limits of a start.

Needs: impl, test

#### FR-013: Accepted results

`req:game-sessions/fr-013#1`

A result MUST only be accepted from the Game Server, never from a browser or a game. The system MUST refuse a result without a change to the session and its value if one of these is true:

- The outcome is none of `completed`, `defeated` and `abandoned`.
- The performance is no integer from 0 to 1000.
- The score is no integer from 0 to the highest score that the catalog named for the game at the charge.
- More continues are listed as applied than were bought.
- The outcome is `completed` sooner after the start than the shortest duration that the catalog named for the game at the charge.

Needs: impl, test, test:game-sessions/fr-013-short, req:game-catalog/fr-001#*

#### FR-014: Payout

`req:game-sessions/fr-014#1`

The payout of a settled session MUST be `floor(stake × performance × 3 / 2000)` beads, computed by the platform. Continues, boosters, season and tournament MUST NOT change it.

Needs: impl, test

#### FR-015: Settlement in one step

`req:game-sessions/fr-015#1`

A settlement MUST record the result, pay the payout, return unused continues, and grant the stitches, the XP and the tournament score of the session together, or do none of it. It MUST NOT depend on whether the account was blocked or the game was withdrawn after the charge.

Needs: impl, test, test:game-sessions/fr-015-blocked, test:game-sessions/fr-015-rollback, req:wallet/fr-006#*

#### FR-016: Leaving a game

`req:game-sessions/fr-016#1`

A session that the player leaves MUST be settled with the score so far, and MUST NOT be refunded. A session counts as left if the player ends it, if their connection was lost for 60 seconds in total, or if the game is still running 870 seconds after the charge. Its outcome MUST be `defeated` if a continue was offered at that instant, and `abandoned` otherwise.

Needs: impl, test, test:game-sessions/fr-016-offer

#### FR-017: Refund after a technical failure

`req:game-sessions/fr-017#1`

The system MUST refund an open paid session without any action of the player in exactly these cases: it did not start within 120 seconds after the charge, its sign of life ran out, or the Game Server reported a failure. The refund MUST return the stake and all bought continues in one step, at most 15 seconds after the case arose. After an interruption in which the platform could not receive reports, the first two cases MUST wait for 90 seconds from its return.

Needs: impl, test, test:game-sessions/fr-017-start, test:game-sessions/fr-017-outage, test:game-sessions/fr-017-unused

#### FR-018: Exactly one end

`req:game-sessions/fr-018#1`

A paid session MUST end exactly once, as `settled` or `refunded`, whatever arrives at the same time or later. The end that is recorded first MUST be final. A repeated result MUST get the first answer again. Any other report after the end MUST be refused, recorded, and change no value.

Needs: impl, test, test:game-sessions/fr-018-late

#### FR-019: Events of the end

`req:game-sessions/fr-019#1`

Each settlement and each refund MUST record exactly one event together with its change, with the instant of the charge as the instant of its cause. An event MUST be delivered again until each of its consumers has recorded it, and a consumer that fails MUST NOT stop the delivery to the others.

Needs: impl, test, test:game-sessions/fr-019-boundary, test:game-sessions/fr-019-consumer, test:game-sessions/fr-019-crash

#### FR-020: Results and history

`req:game-sessions/fr-020#1`

A player MUST be able to see their own paid sessions, newest first, in pages of 20. Each one MUST show the game, the instant of the charge, the state, the stake and the bought continues. A settled one MUST also show outcome, score, performance, payout, returned continues, stitches and XP, and a refunded one the reason and the returned amount. The stitches and XP are those of the settlement. If the stitches were provisional, the page MUST say that a difference can follow, and lead to the loyalty page. Nobody else MUST be able to see them on the pages for players. The pages MUST work without a mouse and at a width of 320 pixels.

Needs: impl, test, test:game-sessions/fr-020-empty, test:game-sessions/fr-020-loading, test:game-sessions/fr-020-keyboard, test:game-sessions/fr-020-phone, test:game-sessions/fr-020-provisional

#### FR-021: Export and deletion

`req:game-sessions/fr-021#1`

The export of an account MUST contain all of its paid sessions with their continues, results and refunds. Refused reports are technical records and MUST NOT be part of it. While a paid session is open, the deletion of the account MUST be refused with the code `open_game_session`. After a deletion, the ended sessions MUST stay without personal data, because the ledger refers to them.

Needs: impl, test, test:game-sessions/fr-021-open, req:player-identity/fr-016#*, req:player-identity/fr-017#*

### Key Entities

- **Paid session**: One attempt of one player at one game. Has a stake, an optional tournament, a state, the instants of charge, start and end, the instance that runs it, and the limit of its sign of life.
- **Continue**: A purchase inside of a paid session. Has a number (1 or 2), a price, and whether it was applied or returned.
- **Result**: Outcome, score, performance, applied continues and duration of a paid session. Exists for settled sessions only.
- **Report**: What the Game Server said about a session, including refused and late reports.
- **Ticket**: The short-lived right of a browser to play one paid session. It is not stored.
- **Event**: The record that a session was settled or refunded, with the state of its delivery to each consumer.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Balance after a failure

`req:game-sessions/sc-001#1`

After the Game Server is killed with 20 running paid sessions, all 20 are refunded and every balance equals the one before the start within 75 seconds after the last sign of life.

Needs: test

#### SC-002: No value from repetition

`req:game-sessions/sc-002#2`

In every generated sequence of starts, purchases, results, failures and cancellations that are repeated, reordered and sent at the same time, at least 200 in an automatic run and 5000 in the complete run of [028 platform-quality](../028-platform-quality/spec.md#fr-001-layers-and-their-moments), every session that ended has exactly one end, and each balance equals the starting balance minus the spend plus the payouts of settled sessions.

Needs: test

#### SC-003: Result at the end of a game

`req:game-sessions/sc-003#2`

A player sees the settled result with the payout within 3 seconds after the game has ended, in 95 of 100 sessions while platform and Game Server are available. An automatic run measures 10 sessions, of which at most one may be later, and a run that the owner starts 100 sessions.

Needs: test

### Outcomes Checked by Hand

- **Understandable refund**: Five people who see a refunded session can say that they lost nothing, and why.
- **Understandable continue**: Five people can say before the purchase what a continue costs and that it does not raise the largest possible payout.

## Assumptions

- The wallet (008) posts a debit or credit inside of the step of its caller and refuses a negative balance.
- Player identity (003) says inside of the same step whether an account may act, and refuses to delete an account with an open paid session.
- The catalog (005) names for each game whether it is published, its highest score and its shortest duration.
- The Game Server (022) shows a player nothing of a paid game before its start was accepted, so that nobody can look at a game and then cancel it.
- Administrators can switch off new paid sessions (023).
- The Game Server (022) sends a sign of life every 10 seconds, repeats reports until they are answered, ends games in time, and pauses a game while the connection is lost.
- Stitches, XP and tournament scores are calculated by their owners. This feature only guarantees that they are granted together with the payout.
- The longest regular game, with its start, one interruption and one continue, fits into 870 seconds. The three planned games last at most 600 seconds.
- Paid sessions are kept as long as the ledger refers to them. After the deletion of an account they contain no personal data.
- All numbers come from the [economy model](../../docs/design/economy.md) or were chosen by the design. None of them was checked by a simulation yet.

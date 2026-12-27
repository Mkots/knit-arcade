# Feature Specification: Tournaments

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Draft. Designed, not implemented. Review by a person is open

**Input**: The brief of the owner: daily and weekly tournaments for one game and tournaments for several games, with one entry, a stake for
every attempt, no limit of attempts, the sum of all results on a scale from 0 to 1000, and prizes of 50, 30 and 20 percent of the entries.

## Goal and Scope

A tournament gives players a reason to come back within a fixed time, and lets them compare their results across games. Players pay one entry,
play as many paid sessions as they like, and the three best share all entries.

**In scope**: rules for a tournament, its states, entries, the attempts that count, the tournament score, places, standings, the closing, prizes,
cancelling, the pages of tournaments, and the records of a player in the export.

**Out of scope**, with the owner of each part:

| Part | Owner |
|---|---|
| Stake, continues, results, payouts and refunds of sessions | `007-game-sessions` |
| Balances, the ledger, and the account that holds the entries | `008-wallet` |
| Stitches for an entry | `009-loyalty` |
| Amounts of XP for participants and places | `011-progression` |
| The formula from score to performance | `018-meteor-rush`, `019-memory-grid`, `020-dungeon-run` |
| Editing, duplicating and publishing a tournament, rights of administrators | `023-content-management` |
| The history of tournaments in a profile | `004-player-profile` |
| Which pages search engines may list, and how a page describes itself | `024-lobby-content` |
| Teams, private tournaments, prizes other than beads, tournaments that repeat by themselves | Nobody. Not planned |

**Actors**: a guest looks at tournaments. A player enters and plays. An administrator creates and cancels. The platform starts, closes and pays
without a person.

## Clarifications

### Session 2026-12-27

- Q: Which entries can an administrator choose? → A: 50, 100 or 200 beads (decided by the design, delegated by the owner)
- Q: Who may enter? → A: Players with at least 5 settled paid sessions. This makes it more expensive to move beads between several accounts of one person (decided by the design, delegated by the owner)
- Q: Does the stake change the tournament score? → A: No. Only performance and the number of attempts do (decided by the design, delegated by the owner)
- Q: How are results of different games added? → A: Each attempt is converted to its performance first, then all are added, also with one game (decided by the design, delegated by the owner)
- Q: What decides between equal scores? → A: Fewer attempts, then the earlier last attempt, then the earlier entry (decided by the design, delegated by the owner)
- Q: Which instant decides if an attempt counts? → A: The instant of its charge. An attempt that starts in the window and ends after it counts (decided by the design, delegated by the owner)
- Q: Can a player withdraw an entry? → A: No. Otherwise players would leave as soon as they are behind (decided by the design, delegated by the owner)
- Q: What happens with fewer than three ranked participants? → A: The tournament is cancelled and all entries are returned (decided by the design, delegated by the owner)
- Q: What happens to a participant who is blocked or deleted at the end? → A: No place and no prize. The entry stays in the pool, and the next participants move up (decided by the design, delegated by the owner)
- Q: May the first version of a tournament begin in the past? → A: No. Everybody gets the whole window, so a daily tournament is published before its day (decided by the design, delegated by the owner)
- Q: Do tournaments repeat by themselves? → A: No. An administrator creates each one and may duplicate an earlier one (decided by the design, delegated by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Enter and play for a place (Priority: P1)

A player finds a running tournament, pays the entry once, plays its games, and sees their score and place change after each attempt.

**Why this priority**: Without entries and attempts there is nothing to rank or to pay.

**Independent Test**: Start a tournament, let two players enter and settle sessions, and compare their scores, places and balances.

**Acceptance Scenarios**:

1. **Given** a running tournament with an entry of 100 and a player with 300 beads and 5 settled paid sessions, **When** the player enters, **Then** the balance is 200, and the pool has 100 beads more.
2. **Given** a participant, **When** attempts with the performances 250, 291 and 610 are settled, **Then** the tournament score is 1151 with 3 attempts.
3. **Given** a player with 4 settled paid sessions, **When** they try to enter, **Then** nothing is charged, and the page says that one more session is needed.
4. **Given** a participant, **When** an attempt is refunded after a technical failure, **Then** score, number of attempts and place are unchanged.

---

### User Story 2 - Receive a prize (Priority: P1)

After the end, the places become final and the first three receive their share without anybody doing something.

**Why this priority**: The entries belong to the participants. They have to be paid out completely and once.

**Independent Test**: Close a tournament with the four players of the example of the economy, and compare places, prizes and ledger.

**Acceptance Scenarios**:

1. **Given** the players A, B, C and D with the scores 1020, 1050, 1151 and 1000 and an entry of 100, **When** the tournament is finalized, **Then** C receives 200, B 120, A 80 and D nothing.
2. **Given** an attempt that was charged one minute before the end, **When** it is settled ten minutes after the end, **Then** it counts, and the places become final only afterwards.
3. **Given** a finalized tournament, **When** the finalization runs again, **Then** no balance and no place changes.
4. **Given** two participants with a valid attempt, **When** the window ends, **Then** the tournament is cancelled, and every entry is returned.

---

### User Story 3 - Understand a tournament before paying (Priority: P2)

A guest or player sees which tournaments run, what they cost, how the score is made, and who is ahead.

**Why this priority**: A player should know before the entry that every attempt costs a stake and that more attempts give a higher score.

**Independent Test**: Open the list and the page of a tournament as a guest on a phone, and with the keyboard only.

**Acceptance Scenarios**:

1. **Given** a running tournament, **When** a guest opens its page, **Then** they see games, entry, pool, prizes, remaining time, rules and standings, and are asked to sign in for the entry.
2. **Given** no running or scheduled tournament, **When** a visitor opens the list, **Then** it says so and still shows the results of ended ones.
3. **Given** a player on the page of a tournament, **When** they choose to enter, **Then** the price and the balance afterwards are shown before they confirm.

---

### User Story 4 - Run a tournament as an administrator (Priority: P2)

An administrator publishes a daily, weekly or free tournament, and cancels one that went wrong.

**Why this priority**: Tournaments have to be offered without a release, and a mistake must not cost players anything.

**Independent Test**: Publish one tournament of each kind and several invalid ones, let players enter one, and cancel it.

**Acceptance Scenarios**:

1. **Given** a valid definition, **When** it is published, **Then** the tournament is visible as scheduled and starts at its instant by itself.
2. **Given** a definition with four games or an entry of 75, **When** it is published, **Then** it is refused, and each reason is named.
3. **Given** a tournament with one entry, **When** an administrator changes its end, **Then** the change is refused.
4. **Given** a running tournament with 10 entries, **When** an administrator cancels it with a reason, **Then** each participant gets their entry back, and payouts of played sessions stay.

---

### Edge Cases

- A player enters at the exact instant of the start: accepted. At the exact instant of the end: refused, nothing is charged (FR-004).
- The balance is smaller than the entry: refused, nothing changes (FR-005).
- A player confirms the entry in two tabs, or repeats the request after a lost answer: one entry, one debit (FR-005).
- A player enters and starts nothing: they have no place, and the entry stays in the pool (FR-009, FR-014).
- An attempt is charged in the last second of the window and has two continues: it counts, whenever it is settled (FR-007, FR-012).
- A start arrives exactly at the end of the window, also as an extra attempt from inside of a game: refused before a charge. The page offers a normal session instead (FR-006).
- A start and the beginning of the closing happen at the same time: either the attempt is charged in the window and the closing waits for it, or it is refused (FR-006, FR-012).
- An attempt ends with performance 0 or because the player left: it is valid and counts as one attempt (FR-007).
- A participant plays a game of the tournament without choosing the tournament: this session does not count (FR-007).
- Two participants have the same score, the same number of attempts and the same instant of the last attempt: the earlier entry decides (FR-009).
- A game of the tournament is hidden while the tournament runs: earlier attempts keep counting, new ones in this game are refused, and the other games go on (FR-006). An administrator can cancel.
- A leading participant is blocked before the finalization: the next ones move up. If the block ended before, they keep their place (FR-013).
- A block leaves only two ranked participants: the tournament is cancelled, and all entries are returned (FR-013, FR-016).
- A participant deletes the account and the tournament is cancelled: the entry cannot be returned to a player and leaves the circulation (FR-017).
- The platform stops during the finalization: nothing of it is visible, and the next run does all of it (FR-015).
- An administrator cancels while the finalization runs: one of them wins completely, and the other one is refused (FR-015, FR-017).
- An administrator cancels while an attempt is open: the session goes on and is settled with its payout, but without a tournament score (FR-017).
- An administrator switches entries off while a tournament runs: new entries are refused without a charge, and participants go on playing (FR-004).
- The entry of a tournament without participants is changed while a player reads the page: the confirmation of the old price is refused, and the new price is shown (FR-020).
- The first entry and a change of the definition happen at the same time: either the change is in force before the entry, or it is refused (FR-003).
- The fast copy of the standings is lost: the page shows the correct standings, and the final places never depend on it (FR-011).
- The end has passed and one attempt is still open: the tournament is shown as closing and not among the running ones (FR-019).
- A participant deletes the account after the finalization: place, score and prize stay, and the name becomes "Former player" (FR-021).
- A tournament ends at 00:00 on the first of a month: its XP belongs to the month before (FR-018).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Valid definition

`req:tournaments/fr-001#1`

A tournament MUST have a name, a start, an end, between 1 and 3 different published games, and an entry of 50, 100 or 200 beads. A definition that breaks a rule MUST be refused as a whole, and every broken rule MUST be named. Whether the games are published is only looked up when the rest is valid.

Needs: impl, test, req:game-catalog/fr-006#*

#### FR-002: Window

`req:tournaments/fr-002#1`

A daily tournament MUST last exactly one day in UTC, a weekly one exactly one ISO week in UTC, and a free one between 1 hour and 14 days. A window includes its start and excludes its end. A new or changed window MUST begin after the instant at which the platform accepts it.

Needs: impl, test, test:tournaments/fr-002-past

#### FR-003: Fixed rules after the first entry

`req:tournaments/fr-003#1`

After the first entry, games, start, end and entry of a tournament MUST NOT change. Only its texts and pictures may change. A change that is refused MUST leave the definition in force untouched.

Needs: impl, test, test:tournaments/fr-003-race

#### FR-004: Right to enter

`req:tournaments/fr-004#1`

The platform MUST accept an entry only while the tournament is running, and only from a player who is not blocked and has at least 5 settled paid sessions since the registration, and only while entries are not switched off by an administrator. A refusal MUST name its reason, and for missing sessions their number.

Needs: impl, test, test:tournaments/fr-004-end, test:tournaments/fr-004-off, req:content-management/fr-018#*

#### FR-005: One paid entry

`req:tournaments/fr-005#1`

An entry MUST be recorded and its price moved from the balance of the player to the pool of the tournament together, or not at all. A player MUST have at most one entry for each tournament, however often the request arrives, and an entry MUST NOT be withdrawn by the player.

Needs: impl, test, test:tournaments/fr-005-tabs, req:wallet/fr-006#*

#### FR-006: Start of an attempt

`req:tournaments/fr-006#1`

A player MUST only be able to start an attempt if they have an entry, the tournament is running, and the game belongs to it. Each attempt is a paid session with any stake that `007-game-sessions` offers. A refused start MUST NOT charge anything. The number of attempts MUST NOT be limited.

Needs: impl, test, test:tournaments/fr-006-extra, test:tournaments/fr-006-race, req:game-sessions/fr-004#*

#### FR-007: Valid attempts

`req:tournaments/fr-007#1`

Exactly those sessions MUST count that were started for this tournament, charged within its window and settled. This includes sessions that the player left, sessions with continues, and results of 0. A refunded or cancelled session MUST NOT count. An attempt MUST count together with the settlement of its session, and only once.

Needs: impl, test, test:tournaments/fr-007-refund, req:game-sessions/fr-015#*

#### FR-008: Tournament score

`req:tournaments/fr-008#1`

The tournament score MUST be the sum of the performance of all valid attempts of a participant. Each attempt MUST be converted to its performance from 0 to 1000 before anything is added, also if the tournament has one game. The stake MUST have no influence.

Needs: impl, test

#### FR-009: Order of places

`req:tournaments/fr-009#1`

Participants with at least one valid attempt MUST be ordered by the higher tournament score, then by fewer valid attempts, then by the earlier charge of their last valid attempt, then by the earlier entry. Two participants MUST NOT share a place. A participant without a valid attempt has no place.

Needs: impl, test

#### FR-010: Live standings

`req:tournaments/fr-010#1`

The page of a running or closing tournament MUST show the first 100 places with nickname, tournament score and number of attempts, and to a participant also their own place. A settled attempt, a block and a deletion MUST be visible in standings that are read 5 seconds later. They MUST be marked as provisional, and blocked and deleted players MUST NOT appear.

Needs: impl, test, req:player-profile/fr-017#*

#### FR-011: Loss of the standings copy

`req:tournaments/fr-011#1`

The final places MUST be computed from the recorded attempts only. If a faster copy of the standings is lost or unavailable, the page MUST still show the correct first 100 places, and no attempt, place or prize may be lost.

Needs: impl, test

#### FR-012: Closing

`req:tournaments/fr-012#1`

A tournament MUST start and stop accepting entries and attempts at its instants without a person. After its end it MUST stay in closing until every attempt that was charged in the window is settled, refunded or cancelled, and MUST then be finalized or cancelled within 60 seconds. A tournament that is still closing 30 minutes after its end MUST be reported to the operator.

Needs: impl, test, test:tournaments/fr-012-late, req:game-sessions/fr-018#*

#### FR-013: Excluded participants

`req:tournaments/fr-013#1`

A participant whose account is blocked or deleted at the instant of the finalization MUST NOT receive a place or a prize. The following participants MUST move up, and the entry MUST stay in the pool.

Needs: impl, test, req:player-identity/fr-019#*

#### FR-014: Prizes

`req:tournaments/fr-014#1`

The pool MUST be the sum of all entries, including those of participants without a place. The second place MUST receive 30 percent and the third 20 percent of it, each rounded down to whole beads, and the first the whole rest. The prizes MUST add up to the pool.

Needs: impl, test

#### FR-015: One finalization

`req:tournaments/fr-015#1`

Final places and prizes MUST take effect together, and only once, also if the finalization is interrupted, repeated or started twice at the same time. The places, scores and prizes of a finalized tournament MUST NOT change afterwards.

Needs: impl, test, test:tournaments/fr-015-interrupted, req:wallet/fr-007#*

#### FR-016: Too few participants

`req:tournaments/fr-016#1`

If fewer than 3 participants can receive a place when the closing is complete, the tournament MUST be cancelled instead of finalized, and every entry MUST be returned as with FR-017. The page MUST name the reason.

Needs: impl, test, test:tournaments/fr-016-block

#### FR-017: Cancelling

`req:tournaments/fr-017#1`

An administrator with the permission for it MUST be able to cancel a tournament with a reason until it is finalized. From then on no entry and no attempt MUST be accepted. Every entry MUST be returned in full and only once, together with the change of the state. The entry of a deleted account MUST leave the circulation instead. Stakes and payouts of its sessions MUST stay as they are, open sessions MUST be settled as normal ones, and a cancelled tournament MUST give no place, prize or XP.

Needs: impl, test, test:tournaments/fr-017-race, test:tournaments/fr-017-deleted, req:content-management/fr-015#*

#### FR-018: XP and season of a tournament

`req:tournaments/fr-018#1`

The finalization MUST cause the XP for taking part once for every participant with a place, and the XP for a place once for each of the first three. Both MUST belong to the season of the last millisecond before the end, however late the finalization runs. A cancelled tournament MUST NOT cause any. The amounts belong to `011-progression`.

Needs: impl, test

#### FR-019: Pages of tournaments

`req:tournaments/fr-019#1`

Guests and players MUST be able to see the running, closing, scheduled and ended tournaments, with the closing ones apart from the running ones, and for each one its state, games, window, entry, pool, prizes and standings or final places. The list MUST show ended ones for 30 days, and the page of a tournament MUST stay available. For a player it MUST also show their entry, valid attempts and score. Entry and start of an attempt MUST work with a keyboard and at a width of 320 pixels.

Needs: impl, test, test:tournaments/fr-019-keyboard, test:tournaments/fr-019-phone, test:tournaments/fr-019-empty, test:tournaments/fr-019-failure, test:tournaments/fr-019-closing, test:tournaments/fr-019-listed

#### FR-020: Rules before paying

`req:tournaments/fr-020#1`

Before a player confirms an entry, the page MUST show its price, the balance afterwards, and these rules: every attempt costs its own stake, the stake does not change the score, all attempts are added so that more attempts can give a higher score, and an entry is only returned if the tournament is cancelled. Nothing MUST be charged without this confirmation, and never another price than the confirmed one.

Needs: impl, test, test:tournaments/fr-020-price

#### FR-021: Export and deletion

`req:tournaments/fr-021#1`

The export of an account MUST contain its entries, valid attempts, places and prizes of all tournaments. After a deletion these records MUST stay without personal data, because they explain movements of value and the results of others, and final places MUST show "Former player" instead of the name.

Needs: impl, test, req:player-identity/fr-016#*, req:player-identity/fr-017#*

### Key Entities

- **Tournament**: name, kind (daily, weekly, free), games, window, entry, state and, if cancelled, the reason. Its states are scheduled, running,
  closing, finalized and cancelled. The last two are final, and every other state can become cancelled.
- **Entry**: the one right of a player to take part in one tournament, with its price and instant.
- **Attempt**: a paid session that was started for a tournament. It is valid if FR-007 holds.
- **Pool**: the beads of all entries. They are held apart from all players until they become prizes or are returned.
- **Standing**: the provisional order of the participants.
- **Result**: the final place, tournament score, number of attempts and prize of a participant. It never changes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Example of the economy

`req:tournaments/sc-001#1`

The four players of the [tournament example](../../docs/design/economy.md#tournament-example) get exactly the performances, scores, places and prizes in its table: 1151, 1050, 1020 and 1000, and 200, 120, 80 and 0 beads.

Needs: test

#### SC-002: No bead lost or created

`req:tournaments/sc-002#1`

After any order of entries, repeated requests, attempts, refunds, blocks, deletions, cancelling and finalization, the pool of an ended tournament is 0, and prizes, returned entries and entries that left the circulation add up to all entries paid.

Needs: test

#### SC-003: Large tournament

`req:tournaments/sc-003#1`

A tournament with 1000 participants and 10 000 valid attempts is finalized within 30 seconds after its last open attempt ended.

Needs: test

### Outcomes Checked by Hand

- **Understanding**: five people who read the page of a tournament can say what an attempt costs and that more attempts can raise the score.

## Assumptions

- The clock of the platform decides about every instant. All windows are in UTC, and pages also show the local time.
- `007-game-sessions` normally ends every session at most 15 minutes after its charge, and later only after an interruption of the platform. A closing therefore normally
  takes less than 17 minutes. It asks whether an attempt is open and never relies on the time.
- `007-game-sessions` allows one open paid session for each player, tells a refund from a settlement, and settles sessions of a player who was
  blocked meanwhile. `003-player-identity` does not delete an account with an open paid session.
- `009-loyalty` and `011-progression` follow the report of a finalized tournament. Stitches and XP appear a moment after the prizes, and each only once.
- `026-seasons` closes a month only after every tournament that ended in it is finalized or cancelled, and all its consequences are processed.
- With entries of 50, 100 and 200 beads every share is a whole number. The rule for rounding is there so that other entries stay safe.
- More time and more beads for stakes give more attempts and a higher score. This follows from the decision to add all attempts. The page
  says it, and the design does not correct it.
- Several accounts of one person can still move beads through a tournament. The 5 sessions only make it more expensive.
- The numbers are hypotheses until the simulations of `028-platform-quality` ran.

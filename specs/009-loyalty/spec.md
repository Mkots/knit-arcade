# Feature Specification: Loyalty

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Implemented. Review by a person is open

**Input**: The brief of the owner: players get loyalty points for what they spend and for regular activity, with a multiplier that follows
from their level in the season before.

## Goal and Scope

A player who plays regularly gets something back for it, whatever the results were. Stitches are the loyalty points of Knit Arcade. This
feature decides how many stitches a paid session, an active day and a tournament entry are worth, grants them exactly once, and explains
each grant.

**In scope**

- Stitches for spend, for active days and for tournament entries
- Use of the season multiplier and of the loyalty booster
- The later correction of grants that were made before the season multiplier was known
- A page that shows how the stitches came about

**Out of scope**

| Subject | Feature that owns it |
|---|---|
| Balance and ledger of the stitches | 008-wallet |
| Spend, settlement and refund of a session | 007-game-sessions |
| Value of the season multiplier, closing of a season | 026-seasons |
| Strength, duration and grant of boosters, stitches of the calendar | 014-daily-rewards |
| Stitches for quests and achievements | 013-daily-quests, 012-achievements |
| Uses of stitches | 010-currency-exchange, 014-daily-rewards, 015-shop |
| Level that the forecast is based on | 011-progression |

**Actors**: the player, who gets stitches and reads the explanation. The settlement of a session and the finalization of a tournament cause
grants, and the finalization of a season corrects them. A guest gets nothing here. An administrator has no function in this feature.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Get stitches for playing (Priority: P1)

A player finishes a paid session and has more stitches than before, in proportion to what they spent.

**Why this priority**: It is the purpose of the feature, and shop, exchange and calendar need stitches to exist.

**Independent Test**: Settle sessions with known spend, multiplier and booster, and compare the ledger with the formula.

**Acceptance Scenarios**:

1. **Given** a season multiplier of 1100 and a loyalty booster of 1500 at the charge, **When** a session with a stake of 50 and one applied continue of 25 is settled, **Then** the player gets 123 stitches for the spend.
2. **Given** a season multiplier of 1000 and no booster, **When** a session with a stake of 20 is settled with a performance of 0, **Then** the player gets 20 stitches for the spend.
3. **Given** a paid session, **When** it is refunded, **Then** the player gets no stitches.
4. **Given** a settled session, **When** its result is delivered again, **Then** the stitches do not change.

---

### User Story 2 - Get stitches for an active day (Priority: P1)

A player who plays at least one paid session on a day gets a fixed amount on top.

**Why this priority**: It rewards regular play without asking for a high spend.

**Independent Test**: Settle several sessions charged on two days and count the grants for active days.

**Acceptance Scenarios**:

1. **Given** no settled session charged today and a multiplier of 1000, **When** the first one is settled, **Then** the player gets 50 stitches for the active day.
2. **Given** the grant for today exists, **When** another session charged today is settled, **Then** there is no second one.
3. **Given** a session charged at 23:59 UTC, **When** it is settled at 00:10 UTC, **Then** the grant belongs to the day of the charge, and the new day is still open.

---

### User Story 3 - Benefit from the last season without waiting (Priority: P1)

A player with a high level in the last season gets more stitches in the new one, also for sessions from the first minutes of the month.

**Why this priority**: Without the correction, playing at the turn of the month would be worth less for no reason.

**Independent Test**: Settle the same session once before and once after the finalization of the season, and compare the totals.

**Acceptance Scenarios**:

1. **Given** the last season is not finalized, **When** a session with a spend of 75 and a booster of 1500 is settled, **Then** the player gets 112 stitches, and the grant is marked as provisional.
2. **Given** this provisional grant, **When** the season is finalized with a multiplier of 1100 for the player, **Then** the player gets 11 more stitches, 123 in total.
3. **Given** a provisional grant, **When** the final multiplier is 1000, **Then** the grant is no longer provisional, and nothing is added.

---

### User Story 4 - Get stitches for a tournament entry (Priority: P2)

A player who paid for a tournament gets stitches for the entry after the tournament was finalized.

**Why this priority**: An entry is spend as well, but tournaments come after sessions.

**Independent Test**: Finalize one tournament and cancel another one, and compare the grants of their participants.

**Acceptance Scenarios**:

1. **Given** an entry of 100 beads and a multiplier of 1200, **When** the tournament is finalized, **Then** the player gets 120 stitches.
2. **Given** a paid entry, **When** the tournament is cancelled, **Then** the player gets no stitches for it.
3. **Given** an active loyalty booster, **When** the tournament is finalized, **Then** it does not change the stitches for the entry.

---

### User Story 5 - Understand the stitches (Priority: P2)

A player opens the loyalty page and sees which rule led to each amount, and what the present level will mean next season.

**Why this priority**: A multiplier that nobody can follow looks arbitrary.

**Independent Test**: Create grants of each kind and compare the page with them.

**Acceptance Scenarios**:

1. **Given** a grant of 123 stitches, **When** the player opens the page, **Then** it shows the spend of 75, the multiplier 1.1, the booster 1.5 and the result.
2. **Given** a level of 21 in the running season, **When** the player opens the page, **Then** the forecast for the next season is 1.2, and it says that it assumes the present level.
3. **Given** no grant yet, **When** the player opens the page, **Then** it explains how to get the first stitches and leads to the games.
4. **Given** a guest, **When** they open the page, **Then** they are asked to sign in.

---

### Edge Cases

- The product of spend, multiplier and booster is no integer: it is rounded down once, at the end (FR-001).
- A session ends with a performance of 0 or is abandoned: it is settled, so its spend counts in full (FR-001).
- A continue was paid and never applied: it is returned and is no spend (FR-003).
- A booster ends or starts between the charge and the settlement: the instant of the charge decides (FR-004).
- A session is charged in one season and settled in the next one: the multiplier of the season of the charge applies (FR-004).
- A settlement fails after the stitches were calculated: neither the settlement nor the stitches exist (FR-002).
- The same settlement arrives twice at the same time: there is one grant (FR-007).
- Two sessions charged on the same day are settled one after the other: only the first settlement grants the active day (FR-005).
- A session charged yesterday is settled today: it grants the active day of yesterday, and the one of today is still open (FR-005).
- The first session of a day is refunded and the second one is settled: the second one grants the active day (FR-005).
- A tournament starts in one season and ends in another: the multiplier belongs to the season of its last instant (FR-006).
- A participant paid the entry and never played: the entry was spent and counts (FR-006).
- An account is deleted before its tournament is finalized: it gets nothing, and all other participants get theirs (FR-006).
- A season is finalized at the moment in which a session is settled: the grant is final from the start, or it is corrected later. It is never missed (FR-009).
- The finalization of a season is announced twice: each grant is corrected once (FR-009).
- The correction stops halfway: it continues with the remaining grants (FR-009).
- The closing of the last season takes hours: grants stay provisional, and the page says so (FR-008, FR-012).
- The player reaches level 51 or more: the forecast shows the largest multiplier and says that it is the largest (FR-013).
- An account is blocked during an open session: the settlement grants its stitches as usual (FR-001).
- The level cannot be read: the page shows everything else, and an error at the forecast (FR-016).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Stitches for the spend of a session

`req:loyalty/fr-001#1`

A settled paid session MUST grant 1 stitch for each bead of its spend, multiplied by the season multiplier and the loyalty booster. With both factors in permille, the result MUST be `floor(spend × season multiplier × loyalty booster / 1 000 000)`, rounded only once. The performance and the outcome of the session MUST NOT change it.

Needs: impl, test, req:game-sessions/fr-011#*, req:seasons/fr-011#*

#### FR-002: Together with the settlement

`req:loyalty/fr-002#1`

The stitches for the spend and for the active day MUST be committed together with the settlement of the session. If one of them fails, none of them may take effect.

Needs: impl, test, test:loyalty/fr-002-failure, req:game-sessions/fr-015#*, req:wallet/fr-006#*

#### FR-003: Nothing without spend

`req:loyalty/fr-003#1`

A refunded session, a returned continue, a demo session and the entry of a cancelled tournament MUST NOT grant stitches.

Needs: impl, test, test:loyalty/fr-003-continue

#### FR-004: Factors of the charge

`req:loyalty/fr-004#1`

The season multiplier and the loyalty booster of a session MUST be those in force at the instant of its charge, however late it is settled. A session without a loyalty booster at that instant MUST count with a booster factor of 1000 permille.

Needs: impl, test, test:loyalty/fr-004-end, req:daily-rewards/fr-015#*

#### FR-005: Active day

`req:loyalty/fr-005#1`

The first settled paid session that was charged on a day in UTC MUST grant 50 stitches multiplied by the season multiplier and rounded down. Each player MUST get this at most once for each day of a charge.

Needs: impl, test, test:loyalty/fr-005-refund

#### FR-006: Tournament entry

`req:loyalty/fr-006#1`

At most 60 seconds after a tournament was finalized, each participant MUST have a grant of 1 stitch for each bead of the entry, multiplied by the season multiplier and rounded down. After an interruption the missing grants MUST follow without help. The multiplier MUST be that of the season of the last instant of the tournament. The grant MUST NOT depend on the place or on the number of attempts. A deleted account MUST NOT get a grant.

Needs: impl, test, test:loyalty/fr-006-idle, test:loyalty/fr-006-deleted, req:tournaments/fr-015#*

#### FR-007: One grant for each cause

`req:loyalty/fr-007#1`

The spend of a session, an active day of a player and an entry in a tournament MUST each lead to at most one grant. A repeated or simultaneous attempt MUST leave the balance unchanged and MUST return the first grant.

Needs: impl, test, test:loyalty/fr-007-event, req:wallet/fr-007#*

#### FR-008: Provisional grant

`req:loyalty/fr-008#1`

While the multiplier of a player for a season is not final, a grant for this season MUST be calculated with 1000 permille instead, MUST be paid at once, and MUST be marked as provisional.

Needs: impl, test, req:seasons/fr-013#*

#### FR-009: Correction after the finalization

`req:loyalty/fr-009#1`

When the multiplier becomes final, each provisional grant MUST be calculated again from its recorded inputs with the final multiplier. The difference to the amount already granted MUST be paid exactly once for each grant, within 5 minutes after the finalization of the season. A difference of 0 MUST NOT create a ledger entry. Afterwards the grant MUST be marked as final.

Needs: impl, test, test:loyalty/fr-009-race, test:loyalty/fr-009-interrupted, test:loyalty/fr-009-zero, req:seasons/fr-009#*

#### FR-010: Limits of the factors

`req:loyalty/fr-010#1`

The loyalty booster MUST only apply to the spend of sessions, never to active days or tournament entries. Neither the season multiplier nor the loyalty booster may change stitches from quests, achievements, the calendar or other rewards, or the price or the result of an exchange or a purchase.

Needs: impl, test

#### FR-011: Record of each grant

`req:loyalty/fr-011#1`

Each grant MUST record its cause, the instant that decided its factors, its base amount, the season multiplier, the booster, the amount paid, the correction if there is one, and whether it is provisional. The recorded inputs MUST be sufficient to calculate the amount again, also after a coefficient was changed.

Needs: impl, test

#### FR-012: Overview of the player

`req:loyalty/fr-012#1`

The loyalty page MUST show the player their balance of stitches, the season multiplier in force with the season and the level it follows from, an active loyalty booster with its end, and whether the active day of today has already been granted. If the multiplier is not final, the page MUST say that the difference is added later.

Needs: impl, test

#### FR-013: Forecast for the next season

`req:loyalty/fr-013#1`

The loyalty page MUST show the multiplier that the present level of the running season would give in the next one. It MUST say that this is the state of now and can still rise. When the largest multiplier is reached, it MUST say so.

Needs: impl, test, test:loyalty/fr-013-largest, req:seasons/fr-011#*, req:progression/fr-008#*

#### FR-014: List of grants

`req:loyalty/fr-014#1`

The loyalty page MUST list the grants of the player, newest first, 20 at a time, each with its cause, base amount, factors, result and instant. A correction MUST be shown at the grant that it belongs to. A new grant during paging MUST NOT repeat or hide an entry on a later page.

Needs: impl, test, test:loyalty/fr-014-paging, test:loyalty/fr-014-cursor

#### FR-015: Rules in words

`req:loyalty/fr-015#1`

The loyalty page MUST state in plain words what earns stitches, that refunded and demo sessions earn none, that stitches do not expire and have no money value, and where they can be used, with links to the shop, the exchange and the calendar.

Needs: impl, test

#### FR-016: States of the page

`req:loyalty/fr-016#1`

Overview, forecast and list MUST each have a state for loading and for an error with a repeat, and the failure of one MUST NOT hide the others. A player without a grant MUST see an explanation and a link to the games instead of an empty list.

Needs: impl, test, test:loyalty/fr-016-loading, test:loyalty/fr-016-empty, test:loyalty/fr-016-partial

#### FR-017: Private data

`req:loyalty/fr-017#1`

A player MUST only be able to read their own grants, multiplier and forecast. A guest MUST be asked to sign in and MUST NOT receive any of these data.

Needs: impl, test

#### FR-018: Usable for everybody

`req:loyalty/fr-018#1`

Every function of the loyalty page MUST work with the keyboard alone and at a width of 320 pixels without horizontal scrolling. A calculation MUST be readable as text in its order, and a provisional grant MUST be recognizable without its colour.

Needs: impl, test, test:loyalty/fr-018-phone

#### FR-019: Export and deletion

`req:loyalty/fr-019#1`

The export of an account MUST contain all its grants. The deletion of an account MUST remove its grants, and a later finalization of a season or a tournament MUST NOT create a new one for it.

Needs: impl, test, req:player-identity/fr-016#*, req:player-identity/fr-017#*

### Key Entities

- **Grant**: Stitches for one cause: the spend of a session, an active day or a tournament entry. It holds the inputs, the result and whether it is provisional. It belongs to one player and refers to its ledger entry.
- **Correction**: The difference that a provisional grant gets when the season multiplier is final. At most one for each grant.
- **Base amount**: The amount before the factors: the spend, 50 for an active day, or the entry.
- **Season multiplier**: Factor of a player for one season, from 026-seasons. It is final or not.
- **Loyalty booster**: Temporary factor for the spend of sessions, from 014-daily-rewards.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Every stitch is explained

`req:loyalty/sc-001#1`

After 1000 randomly chosen settled, refunded and repeated sessions, active days and tournament entries of 20 players, the stitches granted here to each player equal the sum of the formula over their distinct causes, with a difference of 0.

Needs: test

#### SC-002: The turn of the month costs nothing

`req:loyalty/sc-002#1`

For 200 randomly chosen sessions at the start of a season, each player has the same number of stitches 5 minutes after the finalization of the season before, whether the sessions were settled before or after this finalization.

Needs: test

### Outcomes Checked by Hand

- **Clear explanation**: 4 of 5 people who never saw the page can say, with it open, why a given grant has its amount.

## Assumptions

- The coefficients are hypotheses of the [economy model](../../docs/design/economy.md). No simulation ran yet. Changing one needs a new
  revision of the requirement that states it.
- 007-game-sessions reports the spend without returned continues, and calls this feature inside of the settlement.
- 021-tournaments reports each finalized tournament once, with all entries that were paid, also those without an attempt.
- 014-daily-rewards can tell the booster at an instant in the past.
- 026-seasons keeps the multipliers of earlier seasons, because a tournament that ended in one season can be finalized in the next one.
- A blocked player keeps the grants that follow from earlier spend. The block prevents new sessions.

## Clarifications

### Session 2026-12-27

- Q: Which season decides about the stitches for a tournament entry? → A: The one of the last instant of the tournament, as for its XP. All participants of a tournament are then treated alike (decided by the design, delegated by the owner)
- Q: Does a participant without an attempt get stitches for the entry? → A: Yes. The entry was spent and stays in the pool (decided by the design, delegated by the owner)
- Q: What happens at the start of a season, while the level of the last one is not final? → A: The grant is paid with a factor of 1.0 and corrected later, so that no settlement waits (decided by the design, delegated by the owner)
- Q: Does a booster apply to the active day? → A: No. It applies to the spend of sessions only (decided by the design, delegated by the owner)
- Q: Do stitches expire? → A: No. Seasons reset only level, XP and ranking (decided by the design, delegated by the owner)
- Q: Is there a separate page? → A: Yes, one page for signed-in players that the wallet links to. The public profile shows nothing of it (decided by the design, delegated by the owner)
- Q: Is a grant for an entry part of the finalization? → A: No. It follows from its report within a minute, so that an error here cannot hold back the prizes (decided by the design, delegated by the owner)

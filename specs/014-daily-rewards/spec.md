# Feature Specification: Daily Rewards

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Draft. Designed, not implemented. Review by a person is open

**Input**: The brief of the owner: a monthly calendar with a different reward for each day, missed days that can be bought back with points, and
rewards made of points and temporary boosters.

## Goal and Scope

A player finds a small, known reward on each day of a month. Missing a day is no disaster, because it can be bought back with stitches.
This feature also owns the two building blocks that other rewards use: the reward bundle and the booster.

**In scope**

- The calendar of the current month: rewards, claims, missed days, buying back.
- The reward bundle: what it may contain for each source, and granting it once.
- Boosters: strength, duration, order, and which one counts at an instant.
- The theme, texts and pictures of a calendar, as a definition of kind `calendar`.

**Out of scope, and who owns it**

| Subject | Owner |
|---|---|
| Balances, ledger, and the rule that a balance is never negative | 008 wallet |
| Stitches of a session and how a loyalty booster enters the calculation | 009 loyalty |
| XP of a session, levels and their rewards | 011 progression |
| When an achievement or a quest is completed, and how many stitches it is worth | 012 achievements, 013 daily quests |
| Items, and the compensation for an item that is owned already | 015 shop |
| The editor of the calendar, roles, drafts and scheduled publication | 023 content management |
| The block for the calendar on the start page | 024 lobby content |
| Registration, blocks, export and deletion of an account as a whole | 003 player identity |

**Actors**: the player, the administrator who edits a calendar, and the features that grant a bundle or ask for a booster. A guest has no
calendar and is asked to sign in.

## Clarifications

### Session 2026-12-27

- Q: When can the reward of a day be claimed for free? → A: Only on that day in UTC. Later it is a missed day (decided by the design, delegated by the owner).
- Q: Which missed days can be bought back? → A: Those of the current month, from the day of the registration on, until the month ends. The last day of a month
  can therefore never be bought back (decided by the design, delegated by the owner).
- Q: Is the reward of a bought day smaller? → A: No. It is the reward of that day in full. The price makes the difference (decided by the design, delegated by the owner).
- Q: May the stitches of a reward pay for its own price? → A: No. The balance has to cover the whole price before the reward is added (decided by the design,
  delegated by the owner).
- Q: Does a booster wait until the player starts it? → A: No. It starts when it is granted, or after the active one of the same kind (decided by the design,
  delegated by the owner).
- Q: What happens with two boosters of the same kind? → A: The second one adds its 24 hours to the end. Strengths are never added or multiplied, and
  the number of waiting boosters has no limit (decided by the design, delegated by the owner).
- Q: Which reward may contain what? → A: Only levels may contain beads and items. Calendar, quests and achievements contain stitches and boosters
  (the content of the last three was decided by the owner, the rule for items by the design).
- Q: Can an administrator change the amounts of a calendar? → A: No, only its presentation (decided by the design, delegated by the owner).
- Q: Does a changed clock or another time zone of the player move a day? → A: No. Only the clock of the platform in UTC counts (decided by the design, delegated by
  the owner).
- Q: Does a full month or an unbroken series pay extra? → A: No. A series would punish a missed day twice (decided by the design, delegated by the owner).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Claim the reward of today (Priority: P1)

A player opens the calendar, sees the reward of each day of the month, and claims the one of today.

**Why this priority**: It is the feature. Without it there is nothing to miss, to buy back or to decorate.

**Independent Test**: Set the clock to a day, claim, and compare the balance, the boosters and the state of the day.

**Acceptance Scenarios**:

1. **Given** the 5th of a month and an unclaimed day, **When** the player claims it, **Then** they receive 60 stitches and the day is shown as claimed.
2. **Given** the 7th of a month, **When** the player claims it, **Then** they receive 68 stitches and an XP booster that ends 24 hours later.
3. **Given** the same day in two tabs, **When** the player claims in both, **Then** one reward is granted.
4. **Given** a page opened on the 9th, **When** the player claims the 9th after 00:00 UTC of the 10th, **Then** nothing is granted, and the 9th is shown as missed.

---

### User Story 2 - Use boosters (Priority: P1)

A player sees which boosters are active and until when, and sessions that are paid for in that time are worth more XP or stitches.

**Why this priority**: Levels, achievements and the calendar all grant boosters. The settlement of a session needs the answer to which one counts.

**Independent Test**: Grant two boosters of one kind and one of the other, and ask for the effective booster at chosen instants.

**Acceptance Scenarios**:

1. **Given** no active booster, **When** a loyalty booster is granted at 12:00, **Then** it counts from 12:00 until just before 12:00 of the next day.
2. **Given** an XP booster until 18:00, **When** another XP booster is granted, **Then** XP is boosted until 18:00 of the next day, with the same strength.
3. **Given** an XP booster, **When** a loyalty booster is granted, **Then** both are active, and the end of the XP booster is unchanged.
4. **Given** a session charged one minute before the booster ends, **When** it is settled after the end, **Then** the booster counts for it.

---

### User Story 3 - Buy back a missed day (Priority: P2)

A player who missed a day sees its price in stitches, confirms it, and receives the reward of that day.

**Why this priority**: It makes the calendar forgiving and gives stitches another use. The calendar works without it.

**Independent Test**: Skip two days, buy one of them back, and compare the ledger, the boosters and the state of both days.

**Acceptance Scenarios**:

1. **Given** the 10th, a missed 5th and 200 stitches, **When** the player buys back the 5th, **Then** 120 stitches are debited, 60 are granted, and 140 are left.
2. **Given** a missed 7th and 335 stitches, **When** the player buys it back, **Then** it is refused, because the price is 336, and nothing changes.
3. **Given** a player who registered on the 12th, **When** they open the calendar, **Then** days 1 to 11 are not missed and have no price.
4. **Given** a missed day in January, **When** February has started, **Then** it cannot be bought back.

---

### User Story 4 - Receive rewards from other features (Priority: P2)

A level, a quest or an achievement gives a player one bundle, complete and once.

**Why this priority**: Three other features rely on it, but the calendar can be delivered first.

**Independent Test**: Grant a bundle twice with the same key, once with a failure in between, and compare what the player has.

**Acceptance Scenarios**:

1. **Given** a bundle with stitches and a booster, **When** it is granted twice with the same key, **Then** the player has both exactly once.
2. **Given** a bundle for a quest that contains beads, **When** it is granted, **Then** it is refused and nothing in it is granted.
3. **Given** a bundle with three parts, **When** the last part fails, **Then** none of the parts is granted.

---

### User Story 5 - Decorate a month (Priority: P3)

An administrator gives the calendar of a month its name, texts and pictures.

**Why this priority**: It makes months different. A calendar without a definition is complete and usable.

**Independent Test**: Publish a definition for a month, open the calendar, and compare the rewards with those of a month without a definition.

**Acceptance Scenarios**:

1. **Given** a published theme for the current month, **When** a player opens the calendar, **Then** they see its name, texts and pictures.
2. **Given** a definition with an amount for a day, **When** it is published, **Then** it is refused with the reason, and the calendar is unchanged.
3. **Given** a month without a definition, **When** a player opens the calendar, **Then** they see the default theme and all rewards.

---

### Edge Cases

- A claim starts before midnight UTC and is processed after it: the instant at which the platform checks it decides. The day is then missed (FR-003, FR-005).
- The same day is claimed in two tabs, or bought back twice at the same time: one grant and one debit (FR-004).
- The answer to a claim is lost on the way: repeating the same operation gives the first result and grants nothing more (FR-004).
- A month has 28, 29 or 30 days: rewards for the days beyond its end do not exist and cannot be asked for (FR-001).
- The player registers on the last day of a month: this day can be claimed, and no day of the month can be bought back (FR-003, FR-005).
- The last day of a month is missed: it cannot be bought back, and the calendar says when the month ends (FR-006, FR-010).
- A buy-back is confirmed before the month ends and processed after it: it is refused without a debit (FR-006).
- The player tries to buy back today, a future day, a claimed day or a day before the registration: refused without a debit (FR-005).
- The balance covers the price only together with the reward: refused (FR-008).
- Another purchase takes the stitches while a buy-back is processed: only one of the two is paid (FR-008).
- A booster is granted exactly when the active one ends: the end is excluded, so the new one starts at once without a gap (FR-014).
- Two boosters of one kind are granted at the same time: they follow each other, 48 hours in total (FR-014).
- A session is charged before a booster is granted and settled after it: the booster does not count for it (FR-015).
- A booster crosses the end of a season: it goes on with the same end (FR-014).
- A bundle is granted for a blocked account, for example by a session that was still running: it is granted normally, and boosters run while the account is blocked (FR-012).
- A blocked player claims or buys back: refused (FR-003, FR-005).
- A bundle arrives for an account that was deleted meanwhile: nothing is granted, and the feature that asked can go on (FR-020).
- A bundle contains only a booster: it is granted, and the ledger gets no entry of 0 (FR-012).
- A repeated key comes with other content: refused as a defect, and the first grant stays (FR-012).
- A guest opens the page of the rewards: it explains the calendar and leads to the sign-in and the registration (FR-003).
- The definition of the current month is changed in the middle of the month: claims, prices and rewards stay the same (FR-017).
- The text or the picture of one day is missing in a definition: this day shows the default (FR-018).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Calendar of a month

`req:daily-rewards/fr-001#1`

The system MUST offer each player one calendar for the current calendar month in UTC, with exactly one reward for each day that exists in this month.

Needs: impl, test, test:daily-rewards/fr-001-missing-day

#### FR-002: Reward of a day

`req:daily-rewards/fr-002#1`

The reward of day `d` MUST be `40 + 4 × d` stitches, and in addition one XP booster on days 7 and 21, and one loyalty booster on days 14 and 28.

Needs: impl, test

#### FR-003: Claim on the day

`req:daily-rewards/fr-003#1`

A player whose account is not blocked MUST be able to claim the reward of the current day in UTC for free. A claim names its day, and the system MUST refuse it without
any effect when the named day is not the current one at the instant of the check.

Needs: impl, test, test:daily-rewards/fr-003-midnight, test:daily-rewards/fr-003-guest, test:daily-rewards/fr-003-blocked, req:player-identity/fr-019#*

#### FR-004: One reward for each day

`req:daily-rewards/fr-004#1`

The system MUST grant the reward of a day at most once to each player, whether it is claimed or bought back, and also when requests are repeated or arrive at
the same time. A repetition of the same operation MUST return its first result.

Needs: impl, test, test:daily-rewards/fr-004-replay

#### FR-005: Missed days

`req:daily-rewards/fr-005#1`

A player whose account is not blocked MUST be able to buy back exactly these days: days of the current month before the current day, not before the day of their
registration in UTC, whose reward they have not received.

Needs: impl, test, test:daily-rewards/fr-005-registration

#### FR-006: End of buying back

`req:daily-rewards/fr-006#1`

The system MUST refuse to buy back a day from 00:00 UTC of the first day of the following month on.

Needs: impl, test

#### FR-007: Price of a missed day

`req:daily-rewards/fr-007#1`

Buying back a day MUST cost two times the stitches of its reward, plus 200 stitches when the reward contains a booster.

Needs: impl, test

#### FR-008: Payment and reward together

`req:daily-rewards/fr-008#1`

Buying back MUST debit the price and grant the complete reward of the day together or not at all. It MUST be refused when the stitches of the player before the reward are
fewer than the price.

Needs: impl, test, test:daily-rewards/fr-008-short, test:daily-rewards/fr-008-race, req:wallet/fr-004#*, req:wallet/fr-006#*

#### FR-009: Confirmation of the price

`req:daily-rewards/fr-009#1`

Before a day is bought back, the interface MUST show its price, its reward and the balance of stitches, and MUST only go on after the player confirmed.

Needs: impl, test, test:daily-rewards/fr-009-keyboard

#### FR-010: State of each day

`req:daily-rewards/fr-010#1`

The calendar MUST show for each day of the month its reward and one state in words: claimed, bought back, available today, missed with its price, upcoming, or before the
registration. It MUST also show when the current day and the month end.

Needs: impl, test, test:daily-rewards/fr-010-loading, test:daily-rewards/fr-010-unavailable, test:daily-rewards/fr-010-phone

#### FR-011: Content of a bundle

`req:daily-rewards/fr-011#1`

A reward bundle MUST only contain what its source allows, and any other bundle MUST be refused as a whole. A level may contain beads, stitches, boosters and items. The calendar,
a quest and an achievement may contain stitches and boosters only. A bundle never contains XP.

Needs: impl, test

#### FR-012: Granting a bundle

`req:daily-rewards/fr-012#1`

The system MUST grant a bundle completely or not at all, together with its cause, and once for each source key, also while the account is blocked. A repetition with the same content MUST return the first
result, and one with other content MUST be refused.

Needs: impl, test, test:daily-rewards/fr-012-booster-only, test:daily-rewards/fr-012-conflict, test:daily-rewards/fr-012-blocked, test:daily-rewards/fr-012-failure, req:wallet/fr-007#*, req:shop/fr-009#*

#### FR-013: Kinds of boosters

`req:daily-rewards/fr-013#1`

A booster MUST be for XP or for loyalty, have a strength of 1500 permille, and last 24 hours. No other strength or duration exists.

Needs: impl, test

#### FR-014: Start and order of boosters

`req:daily-rewards/fr-014#1`

A booster MUST start at the instant it is granted. If boosters of the same kind are active or waiting, it MUST start when the last of them ends. Boosters of the other
kind and the end of a season MUST have no influence.

Needs: impl, test, test:daily-rewards/fr-014-end, test:daily-rewards/fr-014-parallel

#### FR-015: Effective booster

`req:daily-rewards/fr-015#1`

For an account, a kind and an instant, the system MUST answer 1500 permille when a booster of this kind covers the instant, and 1000 permille otherwise. The start of a
booster is included and its end is excluded. A later grant MUST NOT change the answer for an instant before it.

Needs: impl, test, test:daily-rewards/fr-015-later

#### FR-016: Visible boosters

`req:daily-rewards/fr-016#1`

A player MUST see for each kind whether it is boosted now and when the last booster of this kind ends, together with the statement that only sessions paid for in this
time count.

Needs: impl, test

#### FR-017: Theme of a month

`req:daily-rewards/fr-017#1`

The system MUST accept a definition for a month that sets its name, description and picture, and optionally a text and a picture for each day. It MUST refuse a
definition that contains anything else, such as an amount, a booster or a price, or whose month belongs to another definition already.

Needs: impl, test, req:content-management/fr-010#*, req:content-management/fr-013#*

#### FR-018: Default theme

`req:daily-rewards/fr-018#1`

The calendar MUST show a default name, description, text and picture wherever the definition of the month has none, and MUST stay fully usable without a definition.

Needs: impl, test

#### FR-019: Export of rewards

`req:daily-rewards/fr-019#1`

The export of an account MUST contain its claimed and bought days, its granted bundles, and its boosters with start and end.

Needs: impl, test, req:player-identity/fr-016#*

#### FR-020: Deletion of rewards

`req:daily-rewards/fr-020#1`

After the deletion of an account, the system MUST hold no claimed days, bundles or boosters of it. A bundle for it that arrives later MUST change nothing and MUST be
answered with "nothing granted", which is no failure.

Needs: impl, test, test:daily-rewards/fr-020-late, req:player-identity/fr-017#*

### Key Entities

- **Calendar**: The month in UTC, its days with their rewards, and its presentation. The rewards follow from the rule and are the same for everybody.
- **Day of a player**: That a player received the reward of a day, when, and whether it was claimed or bought back. A missed day is the absence of this record.
- **Reward bundle**: Beads, stitches, boosters and items that are granted together. It has a source (calendar, quest, achievement or level), a key and the instant of its cause.
- **Booster**: A kind (XP or loyalty), a start, an end, and the bundle it came from. Boosters of one kind of one player never overlap.
- **Theme**: The definition of a month with its version: name, description, picture, and texts and pictures of days.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: A complete month

`req:daily-rewards/sc-001#1`

A player who claims every day receives 2744, 2900, 3060 or 3224 stitches in a month of 28, 29, 30 or 31 days, always with exactly two XP and two loyalty boosters.

Needs: test

#### SC-002: Many attempts at the same time

`req:daily-rewards/sc-002#1`

Of 50 simultaneous attempts of one player to receive the same day, with different operation keys, exactly one grants the reward, for claiming and for buying back.

Needs: test

#### SC-003: No gain from buying back

`req:daily-rewards/sc-003#1`

For each of the 31 days, buying back returns at most half of the paid stitches.

Needs: test

#### SC-004: No lost booster time

`req:daily-rewards/sc-004#1`

For any order and any distance in time of 100 granted boosters, no two boosters of one kind overlap, and the boosted time of each kind is exactly 24 hours for each booster.

Needs: test

### Outcomes Checked by Hand

- **Understanding the calendar**: a person who sees the page for the first time can say what they get today, what a missed day costs, and until when it can be bought back.
- **Reading a booster**: a person can say from the page whether the next session is boosted.

## Assumptions

- The amounts are hypotheses, like the whole [economy](../../docs/design/economy.md). 028 platform quality plans the simulation. No simulation has run yet.
- 003 player identity provides the instant of the registration, and refuses blocked and deleted accounts. The operations of a session that is already paid go on for a blocked account.
- 008 wallet posts beads and stitches in the same transaction as their cause and never lets a balance become negative.
- 015 shop grants the items in a bundle and decides about the compensation for an item that is owned.
- 009 loyalty and 011 progression ask for the effective booster at the instant of the charge. Which amounts it applies to is their rule.
- 012, 013 and 011 decide when a bundle is due and what it is worth. They use a key that is unique for their cause, and accept "nothing granted" for a deleted account.
- The calendar shows the current month only. Earlier months are in the history of the wallet and in the export.
- A reminder by email or push message for an unclaimed day is not part of this feature.
- All boundaries are in UTC. 025 app shell shows them in the local time of the player.

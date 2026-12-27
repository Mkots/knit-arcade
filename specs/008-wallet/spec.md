# Feature Specification: Wallet

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Implemented. Review by a person is open

**Input**: The brief of the owner: one wallet with a starting balance, a bonus for a confirmed email address, a free refill once a day up to a
minimum, and an append-only ledger that explains every balance.

## Goal and Scope

Every player has one wallet with two balances: beads, the virtual currency, and stitches, the loyalty points. Neither has a money value. The
wallet records each change once, never loses one, and can explain each balance from its history.

**In scope**: both balances, the ledger, the starting balance, the amount of the bonus for a confirmed address, the daily refill, corrections by
administrators, the history for players and administrators, and the daily check of the books.

**Out of scope**, with the feature that owns it:

| Subject | Owner |
|---|---|
| Creating and deleting accounts, confirming addresses, blocks | Player identity |
| Stakes, payouts, continues and refunds: when and how much | Game sessions |
| How many stitches a session, a day or a tournament is worth | Loyalty |
| Turning stitches into beads | Currency exchange |
| Prices of items, buying back days, contents of reward bundles | Shop, daily rewards |
| Entries and prizes of tournaments | Tournaments |
| Roles, permissions and audit of administrators | Content management |
| The balance in the header of every page | App shell |
| Real money, deposits, withdrawals, gifts between players | Nobody. Permanently excluded |

**Actors**: a player, an administrator with the right to read or to correct wallets, an operator who gets alarms, and the other features of the
platform that move value.

## Clarifications

### Session 2026-12-27

- Q: Does the refill add 100 beads or fill up to 100? → A: It fills up to 100, so it adds 91 to 100 beads (decided by the design, delegated by the owner)
- Q: To how many beads does it fill up, after the first simulation of the economy? → A: To 500 instead of 100, so it adds 491 to 500 beads (decided by the owner)
- Q: Is the refill given automatically? → A: No. The player asks for it, so that the time of the one refill of a day is their choice (decided by the design, delegated by the owner)
- Q: May a player use the refill during a paid session? → A: No. The session may still pay out or be refunded, so the balance is not final (decided by the design, delegated by the owner)
- Q: Can one transaction of the ledger concern several players? → A: No. Prizes for three players are three transactions, committed together by their owner (decided by the design, delegated by the owner)
- Q: What happens to beads in an escrow that belong to nobody, such as the entry of a deleted player in a cancelled tournament? → A: They go to the sink with a kind of their own, so that every escrow ends at 0 (decided by the design, delegated by the owner)
- Q: What does the ledger record if an amount is 0, such as the payout for a performance of 0? → A: Nothing. The result is in the history of sessions (decided by the design, delegated by the owner)
- Q: What does a player see of a correction by an administrator? → A: That it was a correction, with amount and time. The name and the reason are only for administrators, because a reason may mention other people (decided by the design, delegated by the owner)
- Q: May the daily check repair a difference? → A: No. It reports, and a person decides (decided by the design, delegated by the owner)
- Q: What happens to the reasons of corrections when the account is deleted? → A: They are erased, because free text may contain personal data. Amount, time and administrator stay (decided by the design, delegated by the owner)
- Q: May the wallet of a blocked account be corrected? → A: Yes, because a block can be the reason for a correction. The wallet of a deleted account cannot (decided by the design, delegated by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Start with beads (Priority: P1)

A new player has beads right after the registration and can play at once. Confirming the address adds a bonus.

**Why this priority**: Without a balance there is no paid session, and all other features of value build on the ledger.

**Independent Test**: Create an account, read the wallet, and compare both balances with the history.

**Acceptance Scenarios**:

1. **Given** a visitor, **When** their account is created, **Then** the wallet has 1000 beads and 0 stitches, and the history has one entry, the starting balance.
2. **Given** a registration that fails at any step, **When** it is over, **Then** neither an account nor a transaction exists.
3. **Given** a player with 1000 beads, **When** their address is confirmed for the first time, **Then** they have 1500 beads.
4. **Given** a player who already had the bonus, **When** the link is opened again or another address is confirmed, **Then** the balance does not change.

---

### User Story 2 - Rely on the balance (Priority: P1)

A player spends and receives value in many features, sometimes from two devices and over a bad connection. Nothing is charged twice, nothing is
paid twice, and no balance is ever below zero.

**Why this priority**: A single wrong balance destroys the trust in every other feature.

**Independent Test**: Send random debits and credits at the same time, repeat some, interrupt others, and compare the balances with the sums of the ledger.

**Acceptance Scenarios**:

1. **Given** 50 beads, **When** two debits of 50 beads arrive at the same time, **Then** one succeeds, the other is refused, and the balance is 0.
2. **Given** a debit whose answer was lost, **When** it is repeated with the same key, **Then** the first result is returned and nothing is charged again.
3. **Given** a used key, **When** it arrives with another amount, **Then** it is refused as a conflict.
4. **Given** a debit whose purpose fails, **When** the operation is over, **Then** the balance and the ledger are as before.

---

### User Story 3 - Get back into the game (Priority: P1)

A player without beads gets a free refill once a day.

**Why this priority**: Without it, a player who lost everything may never play for value again.

**Independent Test**: Set the balance to 9 beads, ask for the refill twice, and set the clock to the next day.

**Acceptance Scenarios**:

1. **Given** 9 beads, no open paid session and no refill today, **When** the player asks for the refill, **Then** they have 500 beads.
2. **Given** 10 beads, **When** the player asks for the refill, **Then** it is refused, and the page says below which balance it is possible.
3. **Given** a refill today and 0 beads, **When** the player asks again, **Then** it is refused, and the page shows when the next one is possible.
4. **Given** an open paid session and 0 beads, **When** the player asks for the refill, **Then** it is refused because of the session.

---

### User Story 4 - Understand the balance (Priority: P2)

A player looks up where beads and stitches came from and where they went.

**Why this priority**: It answers most questions without support, but playing works without it.

**Independent Test**: Create a wallet with 45 transactions of all kinds and page through the history.

**Acceptance Scenarios**:

1. **Given** 45 transactions, **When** the player opens the history and asks for more twice, **Then** they have seen each one exactly once, the newest first.
2. **Given** a paid session with a continue and a payout, **When** the player opens the history, **Then** it has three entries that name the game.
3. **Given** a filter for stitches, **When** the player uses it, **Then** only transactions that change stitches are listed.
4. **Given** a guest, **When** they open the wallet, **Then** they are asked to sign in and see no balance.

---

### User Story 5 - Correct a mistake (Priority: P2)

An administrator with the right to do so adds or removes beads or stitches and gives a reason.

**Why this priority**: Mistakes happen, and without this path somebody would change data by hand.

**Independent Test**: Correct a balance up and down, repeat the command, and read the history as a player and as an administrator.

**Acceptance Scenarios**:

1. **Given** an administrator with the right, **When** they add 500 beads with a reason, **Then** the balance rises by 500, and the ledger has the administrator and the reason.
2. **Given** a balance of 300 beads, **When** they remove 301, **Then** it is refused and nothing changes.
3. **Given** a reason with 9 characters or an amount of 10 001, **When** they send the correction, **Then** it is refused.
4. **Given** an administrator without the right, **When** they send a correction, **Then** it is refused.

---

### User Story 6 - Notice a wrong balance (Priority: P2)

An operator learns within a day if a balance and its history differ.

**Why this priority**: It is the last line of defence. The rules above should make it unnecessary.

**Independent Test**: Falsify one balance in a test database past all rules, run the check, and look for the alarm and for unchanged data.

**Acceptance Scenarios**:

1. **Given** correct books, **When** the check runs, **Then** it reports success with the number of checked balances.
2. **Given** a balance that differs from its history by 1, **When** the check runs, **Then** an alarm names the account identifier, the currency and the difference, and no balance changes.

---

### User Story 7 - Take or leave the data (Priority: P2)

A player gets all entries of the wallet with the export of the account. After the deletion of the account, no value and no personal data is left.

**Why this priority**: Both are rights of a player, but only few use them.

**Independent Test**: Export an account with transactions of several kinds, delete it, and look for balances, reasons and new transactions.

**Acceptance Scenarios**:

1. **Given** a wallet with 45 transactions, **When** the player exports the account, **Then** the file has both balances and all 45 transactions.
2. **Given** 700 beads and 300 stitches, **When** the account is deleted, **Then** both balances are 0, and one transaction explains it.
3. **Given** a deleted account with a correction, **When** an administrator reads its transactions, **Then** amount, time and administrator are there, and the reason is not.

---

### Edge Cases

- Two debits at the same time, and the balance covers only one: one succeeds, the other is refused (FR-004).
- A debit of exactly the whole balance: it succeeds, and the balance is 0 (FR-004).
- An escrow should pay more than it holds: refused (FR-004).
- The same key arrives twice at the same time: one transaction exists, and both get its result (FR-007).
- The same key arrives with another amount, kind, player or reference: refused, and the first transaction stays (FR-007).
- The process stops in the middle of an operation: nothing of it exists, and the repetition does it once (FR-006, FR-007).
- An operation is worth 0: no transaction is created (FR-003).
- A blocked player is owed a refund or a payout: it is recorded normally (FR-005).
- The address is confirmed twice at the same time: one bonus (FR-009).
- Refill at 9, at 10 and at 0 beads: 491 beads, refused, 500 beads (FR-010).
- With exactly 10 beads, a refill and the start of a paid session for 10 beads at the same time: the session starts, and the refill is refused in either order (FR-010).
- Refill at 23:59:59.999 and again at 00:00:00.000 UTC, both with less than 10 beads: both succeed, because they belong to two days (FR-011).
- Two refills at the same time with different keys: one succeeds, the other is refused (FR-011).
- The wallet cannot be read: the page says so and offers to try again. It never shows 0 instead (FR-012).
- A new transaction appears while the player pages through the history: no entry is repeated or missing (FR-013).
- A player without any change of stitches filters for stitches: the page says that there is nothing yet (FR-013).
- An exchange with two amounts is the last transaction on a page of an administrator: both amounts are on this page, and the next page starts with the transaction before it (FR-016).
- A correction would lead below zero: refused as a whole, not reduced to what is there (FR-004, FR-015).
- An account with 0 beads and 0 stitches is deleted: there is no closing transaction (FR-003, FR-017).
- Something should be recorded for a deleted account: refused (FR-017).
- The check runs while players play: it compares one consistent state and raises no false alarm (FR-018).
- The ephemeral data of the platform is lost: balances, history and the refill are unchanged (SC-003).

## Requirements *(mandatory)*

### Kinds of Transactions

The closed list for FR-005. The direction is the only one that the kind allows.

| Kind | Currency | Direction | Other side |
|---|---|---|---|
| `starting_grant`, `email_bonus`, `daily_refill`, `level_reward` | Beads | To the player | Issuance |
| `session_stake`, `session_continue` | Beads | From the player | Games |
| `session_payout`, `session_refund`, `continue_refund` | Beads | To the player | Games |
| `tournament_entry` | Beads | From the player | Escrow of the tournament |
| `tournament_prize`, `tournament_refund` | Beads | To the player | Escrow of the tournament |
| `escrow_forfeit` | Beads | No player. From the escrow of a tournament | Sink |
| `loyalty_session`, `loyalty_activity`, `loyalty_tournament`, `loyalty_season_topup`, `reward_bundle`, `item_compensation` | Stitches | To the player | Issuance |
| `shop_purchase`, `calendar_buyback` | Stitches | From the player | Sink |
| `exchange` | Both | Stitches from the player, beads to the player | Sink for stitches, issuance for beads |
| `admin_adjustment` | One of both | Either | Issuance for an addition, sink for a removal |
| `account_closure` | One or both | From the player | Sink |

### Functional Requirements

#### FR-001: Two balances

`req:wallet/fr-001#1`

Every account MUST have exactly one wallet with one balance of beads and one of stitches, both whole numbers.

Needs: impl, test

#### FR-002: Append-only ledger

`req:wallet/fr-002#1`

Every change of a balance MUST be recorded as a transaction in the ledger. The ledger MUST refuse to change or remove a recorded transaction, also when the platform itself tries it. A mistake is corrected by a further transaction.

Needs: impl, test

#### FR-003: Balanced transactions

`req:wallet/fr-003#1`

Each transaction MUST name both sides of every movement, and its amounts MUST add up to 0 for each currency. A movement of 0 MUST NOT be recorded.

Needs: impl, test, test:wallet/fr-003-zero

#### FR-004: No balance below zero

`req:wallet/fr-004#1`

A transaction that would take a balance of a player or the escrow of a tournament below 0 MUST be refused as a whole because of the balance, also when several arrive at the same time. A debit of exactly the balance MUST succeed.

Needs: impl, test, test:wallet/fr-004-concurrent, test:wallet/fr-004-escrow

#### FR-005: Closed list of kinds

`req:wallet/fr-005#1`

A transaction MUST have one of the kinds listed above and MUST keep to the currency, direction and other side of its kind. It MUST NOT concern more than one player, so no transaction moves value from one player to another.

Needs: impl, test

#### FR-006: One commit with the cause

`req:wallet/fr-006#1`

A transaction, the changed balance and the operation that caused them MUST take effect together or not at all.

Needs: impl, test, test:wallet/fr-006-crash

#### FR-007: Each operation once

`req:wallet/fr-007#1`

Every transaction MUST have a unique key of its operation. Repeating a key with the same content MUST return the first result without another change, however much later. Repeating it with other content MUST be refused as a conflict.

Needs: impl, test, test:wallet/fr-007-concurrent, test:wallet/fr-007-conflict

#### FR-008: Starting balance

`req:wallet/fr-008#1`

The creation of an account MUST grant 1000 beads and 0 stitches, once, together with the account. An account without this transaction MUST NOT exist.

Needs: impl, test

#### FR-009: Bonus for a confirmed address

`req:wallet/fr-009#1`

The first confirmation of an email address of an account MUST grant 500 beads. An account MUST NOT get this bonus a second time, also not for another address.

Needs: impl, test, test:wallet/fr-009-concurrent

#### FR-010: Daily refill

`req:wallet/fr-010#2`

A player with fewer than 10 beads and without an open paid session MUST be able to ask for a refill that raises the balance to exactly 500 beads. Otherwise it MUST be refused with the reason: a sufficient balance or an open session.

Needs: impl, test, test:wallet/fr-010-race, req:game-sessions/fr-003#*

#### FR-011: One refill a day

`req:wallet/fr-011#1`

A player MUST get at most one refill on each day in UTC, by the clock of the platform. A further one on the same day MUST be refused with the instant from which the next one is possible.

Needs: impl, test, test:wallet/fr-011-midnight, test:wallet/fr-011-concurrent

#### FR-012: Wallet page

`req:wallet/fr-012#1`

A signed-in player MUST see both balances, whether the refill is possible now and otherwise why not, and that beads and stitches have no money value and cannot be bought, paid out or given away. If the balances cannot be read, the page MUST say so, offer another try, and MUST NOT show a number.

Needs: impl, test, test:wallet/fr-012-unavailable

#### FR-013: History for the player

`req:wallet/fr-013#1`

A player MUST be able to read all transactions of their own wallet and of no other, the newest first, in pages of 20, for both currencies or one of them. Paging MUST show each transaction exactly once, also when new ones are added meanwhile.

Needs: impl, test, test:wallet/fr-013-paging, test:wallet/fr-013-empty

#### FR-014: Content of an entry

`req:wallet/fr-014#1`

An entry of the history MUST show the kind in words, the signed amount, the currency, the balance after it, the instant, and the name of the game, tournament or item that it concerns, in the language of the page or otherwise in English. A correction MUST be shown as one, without the administrator and the reason.

Needs: impl, test, test:wallet/fr-014-language

#### FR-015: Correction by an administrator

`req:wallet/fr-015#1`

An administrator with the right for corrections MUST be able to add or remove 1 to 10 000 beads or stitches of one player with one command. It MUST have a reason of 10 to 500 characters, and the ledger MUST keep the administrator and the reason. Without the right or outside of these limits it MUST be refused.

Needs: impl, test, test:wallet/fr-015-refused, req:content-management/fr-014#*

#### FR-016: Ledger for administrators

`req:wallet/fr-016#1`

An administrator with the right to read wallets MUST be able to read the balances and all transactions of one account, in pages of at most 50 transactions that never separate the amounts of one transaction, with key, reference and the administrator of a correction, and its reason as long as the account exists. This MUST also work for a blocked and for a deleted account.

Needs: impl, test, test:wallet/fr-016-paging, req:content-management/fr-014#*

#### FR-017: Closing a wallet

`req:wallet/fr-017#1`

The deletion of an account MUST take both balances to 0 with one transaction, together with the deletion. Its transactions MUST stay under its identifier without personal data, so the reasons of its corrections MUST be erased. Any later transaction for it MUST be refused.

Needs: impl, test, test:wallet/fr-017-closed

#### FR-018: Daily check of the books

`req:wallet/fr-018#1`

Once a day the platform MUST compare, on one consistent state, each balance with the sum of its transactions, and check that all transactions add up to 0 for each currency. A difference MUST raise an alarm with the side or account identifier, the currency and the amount. The check MUST NOT change a balance or a transaction.

Needs: impl, test

#### FR-019: Export

`req:wallet/fr-019#1`

The export of an account MUST contain both balances and all its transactions with the content that the player sees in the history.

Needs: impl, test

#### FR-020: Usable by everybody

`req:wallet/fr-020#1`

The wallet page, its history and the refill MUST work with a keyboard alone and at a width of 320 pixels without scrolling sideways. The result of a refill MUST be announced to assistive technology, and the sign of an amount MUST NOT be shown by color alone.

Needs: impl, test

### Key Entities

- **Wallet**: belongs to one account and has a balance for each currency. Created and closed with the account.
- **Transaction**: one operation of value. Has an identifier, a key, a kind, an instant, a reference to its cause, and two or more movements. Never changes. A correction also has an administrator, and a reason until the account is deleted.
- **Movement**: a signed amount of one currency on one side of a transaction. For a player it also has the balance after it.
- **Sides of the platform**: issuance, where value comes from, sink, where it disappears, games for stakes and payouts, and one escrow for each tournament. Issuance and games may be below 0, because they show what the platform gave out.
- **Refill of a day**: account and day in UTC. Exists at most once.
- **Report of the check**: instant, number of checked balances, differences.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Books always balance

`req:wallet/sc-001#1`

After 10 000 random operations on 50 wallets, with repeated keys, refused debits and up to 8 operations at the same time, every balance equals the sum of its transactions, every currency adds up to 0, and no balance of a player was ever below 0.

Needs: test

#### SC-002: No double spending

`req:wallet/sc-002#1`

Of 100 simultaneous debits of 10 beads with different keys on a balance of 100 beads, exactly 10 succeed and the balance is 0.

Needs: test

#### SC-003: Independent of ephemeral data

`req:wallet/sc-003#1`

After all ephemeral data of the platform is deleted, every balance, every history and the right to a refill are the same as before.

Needs: test

### Outcomes Checked by Hand

- **Understandable history**: a person who has not seen the page before can explain from the history of ten sessions why the balance is what it is.

## Assumptions

- The amounts of this feature are hypotheses of the [economy model](../../docs/design/economy.md) (E01, E02, E06). The simulations of platform quality check them.
- A paid session ends after a limited time, which game sessions defines. A player therefore never waits long for the refill because of it.
- The roles of content management decide who may read or correct wallets. This feature only checks the right that a command proves.
- Every feature that moves value decides its amounts, its keys and whether a blocked player may do it. The wallet checks the kind, the balance and the key.
- Transactions are kept without an end. At the planned size of the platform their number allows that.
- Balances stay far below the largest whole number that all parts of the platform represent exactly, because every source of value has a limit in its own feature.

# Feature Specification: Currency Exchange

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Implemented. Review by a person is open

**Input**: The brief of the owner: players can exchange loyalty points into the virtual currency, in this direction only.

## Goal and Scope

A player turns stitches into beads at a fixed rate. It is a way out for somebody who has no beads left, and deliberately a poor use of
stitches. The page shows this before the player decides.

**In scope**: the rate, the steps, the daily limit, the preview, the exchange itself and the comparison with the shop.

**Out of scope**, with the feature that owns it:

| Subject | Owner |
|---|---|
| Balances, ledger, history, the daily refill | Wallet |
| How stitches are earned | Loyalty, daily quests, achievements, daily rewards |
| Items and their prices | Shop |
| Switching the exchange off and on | Content management |
| Turning beads into stitches, undoing an exchange | Nobody. Does not exist |
| Real money in either direction | Nobody. Permanently excluded |

**Actors**: a player. Guests and administrators cannot exchange anything.

## Clarifications

### Session 2026-12-27

- Q: Can an administrator edit the rate? → A: No. It is part of the economy, which only changes with a release (decided by the design, delegated by the owner)
- Q: What happens if the rate changes between the preview and the confirmation? → A: The confirmation names both amounts. If they no longer match the rate, it is refused and a new preview is shown (decided by the design, delegated by the owner)
- Q: Is an amount above the daily limit or the balance reduced to what is possible? → A: No. It is refused as a whole, so that nobody gets something other than what they confirmed (decided by the design, delegated by the owner)
- Q: May a player exchange during a paid session? → A: Yes. It can pay for a continue, and it has no influence on the result (decided by the design, delegated by the owner)
- Q: Does an exchange count as spend? → A: No. It gives no XP and no stitches, and counts for no quest or achievement (decided by the design, delegated by the owner)
- Q: What can a player do while the result of an exchange is unknown? → A: Only repeat it with the same key. A new one could exchange twice, and an exchange is final (decided by the design, delegated by the owner)
- Q: Which day does an exchange belong to? → A: The day in UTC at which the platform carries it out, not when the page was opened (decided by the design, delegated by the owner)
- Q: What is compared with the shop? → A: The fixed price of each rarity with the beads for the same stitches. This needs no choice of single items (decided by the design, delegated by the owner)
- Q: How many stitches can be exchanged on a day, after the first simulation of the economy? → A: 5000 instead of 10 000 (decided by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Exchange stitches into beads (Priority: P1)

A player chooses an amount of stitches, sees what they get, confirms, and has the beads.

**Why this priority**: It is the whole purpose of the feature.

**Independent Test**: Give a player 1000 stitches, exchange 300, and compare both balances and the history.

**Acceptance Scenarios**:

1. **Given** 1000 stitches and 0 beads, **When** the player confirms an exchange of 300 stitches, **Then** they have 700 stitches and 15 beads, and the history has one exchange with both amounts.
2. **Given** 250 stitches, **When** the player asks for 300, **Then** it is refused because of the balance, and nothing changes.
3. **Given** an exchange whose answer was lost, **When** it is repeated with the same key, **Then** the first result is returned and nothing is exchanged again.
4. **Given** 1000 stitches, **When** the player asks for 150, **Then** it is refused, because only multiples of 100 are possible.
5. **Given** an exchange whose answer was lost, **When** the player closes the confirmation and comes back to it, **Then** the page offers only its repetition and says why.

---

### User Story 2 - Decide with open eyes (Priority: P1)

Before confirming, the player sees the effect, that it is final, and what the stitches are worth in the shop.

**Why this priority**: The exchange is the worst use of stitches. Without this information a player would be misled.

**Independent Test**: Open the page with a known balance and compare every number with the rules.

**Acceptance Scenarios**:

1. **Given** 2000 stitches and 40 beads, **When** the player chooses 500, **Then** the page shows 25 beads to receive, 1500 stitches and 65 beads afterwards, and that it cannot be undone.
2. **Given** the page is open, **When** the player looks at the comparison, **Then** each rarity of the shop has its price and the beads for the same stitches.
3. **Given** a preview, **When** the player leaves without confirming, **Then** nothing changed.

---

### User Story 3 - Know the daily limit (Priority: P2)

A player sees how much they can still exchange today and when the limit starts again.

**Why this priority**: The limit protects the economy. Few players should reach it.

**Independent Test**: Exchange up to the limit, try again, and set the clock to the next day.

**Acceptance Scenarios**:

1. **Given** 4900 stitches exchanged today, **When** the player asks for 200, **Then** it is refused, and the page says that 100 are left today.
2. **Given** 5000 stitches exchanged today, **When** the player opens the page, **Then** no amount can be chosen, and the page shows when the limit starts again.
3. **Given** the limit was reached yesterday, **When** a new day starts in UTC, **Then** 5000 stitches are possible again.

---

### Edge Cases

- An amount of 0, a negative one, one with a fraction, or 50: refused, nothing changes (FR-002).
- Exactly 100 with a balance of exactly 100: the player gets 5 beads and has 0 stitches (FR-002, FR-003).
- Exactly 5000 on a new day: succeeds and uses up the limit. Another 100 on this day, or 5100 at once, is refused (FR-004).
- Two exchanges at the same time that together exceed the limit or the balance: one succeeds, the other is refused (FR-003, FR-004).
- The same key arrives twice at the same time: one exchange, and both get its result (FR-006).
- The answer to an exchange is lost, and the player closes the confirmation and opens the exchange again: the page only offers to repeat the same exchange, and the stitches are exchanged once (FR-015).
- The same key arrives with another amount: refused as a conflict (FR-006).
- An exchange from yesterday is repeated today with the same key: the first result, and the limit of today is not touched (FR-004, FR-006).
- Exchanges at 23:59:59.999 and at 00:00:00.000 UTC: they count for two days (FR-004).
- The page was opened before midnight and confirmed after it: the exchange counts for the new day (FR-004).
- The confirmation names 5 beads for 100 stitches, and the rate is another one now: refused, and the page shows a new preview (FR-007).
- The process stops during an exchange: both balances are as before, and the repetition does it once (FR-003, FR-006).
- A purchase in the shop takes the stitches between preview and confirmation: refused because of the balance (FR-003).
- A player with fewer than 100 stitches opens the page: it says how many are needed, and nothing can be confirmed (FR-008).
- The balances cannot be read: the page says so, and nothing can be confirmed (FR-008).
- A guest or a blocked player asks for an exchange: refused, nothing changes (FR-010).
- The exchange is switched off after a request was carried out, and the request is repeated: the first result (FR-006, FR-014).
- An administrator removes the beads of an exchange later: the rest of the limit for that day does not change (FR-004).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Fixed rate

`req:currency-exchange/fr-001#1`

An exchange MUST give 5 beads for each 100 stitches, for every player and at every time. No level, season or booster may change the rate.

Needs: impl, test

#### FR-002: Steps

`req:currency-exchange/fr-002#1`

The amount of an exchange MUST be a multiple of 100 stitches and at least 100. Any other amount MUST be refused with the reason.

Needs: impl, test

#### FR-003: Both balances or none

`req:currency-exchange/fr-003#1`

An exchange MUST remove the stitches and add the beads in one transaction of the ledger. If the stitches are not sufficient or any part fails, it MUST be refused as a whole, and neither balance may change.

Needs: impl, test, test:currency-exchange/fr-003-exact, test:currency-exchange/fr-003-outdated, req:wallet/fr-004#*, req:wallet/fr-006#*

#### FR-004: Daily limit

`req:currency-exchange/fr-004#2`

A player MUST NOT exchange more than 5000 stitches on one day in UTC, by the clock of the platform at the exchange. An amount above the rest of the day MUST be refused as a whole, with the rest and the instant at which the limit starts again. Every exchange that was carried out counts, and nothing else does.

Needs: impl, test, test:currency-exchange/fr-004-concurrent, test:currency-exchange/fr-004-midnight

#### FR-005: One direction

`req:currency-exchange/fr-005#1`

The platform MUST NOT offer players any way to turn beads into stitches or to undo an exchange.

Needs: impl, test

#### FR-006: Each exchange once

`req:currency-exchange/fr-006#1`

Every exchange MUST have a unique key of the player's intent. Repeating it with the same content MUST return the first result without another exchange, also on a later day. Repeating it with other content MUST be refused as a conflict.

Needs: impl, test, test:currency-exchange/fr-006-next-day, test:currency-exchange/fr-006-conflict, req:wallet/fr-007#*

#### FR-007: Exactly what was confirmed

`req:currency-exchange/fr-007#1`

A confirmation MUST name the stitches to give and the beads to receive. If the beads differ from the rate in force, the exchange MUST be refused, and the player MUST get a new preview.

Needs: impl, test, test:currency-exchange/fr-007-preview

#### FR-008: State of the exchange

`req:currency-exchange/fr-008#1`

The page MUST show the rate, both balances, the rest of the daily limit, the instant at which it starts again, and the largest amount that is possible now. If nothing can be exchanged or the balances cannot be read, it MUST say why, and MUST NOT offer a confirmation.

Needs: impl, test, test:currency-exchange/fr-008-too-few, test:currency-exchange/fr-008-unavailable

#### FR-009: Preview

`req:currency-exchange/fr-009#1`

Before the confirmation, the player MUST see for the chosen amount the beads to receive, both balances after it, and that an exchange cannot be undone. A preview MUST NOT change or reserve anything.

Needs: impl, test

#### FR-010: Only active players

`req:currency-exchange/fr-010#1`

An exchange without a signed-in account, or for a blocked or deleted one, MUST be refused. A player MUST only be able to exchange from their own wallet.

Needs: impl, test, test:currency-exchange/fr-010-blocked, req:player-identity/fr-019#*

#### FR-011: Comparison with the shop

`req:currency-exchange/fr-011#1`

The page MUST show for each rarity of the shop its price in stitches next to the beads that the same stitches give here, and MUST link to the shop. The prices MUST be those that the shop charges.

Needs: impl, test, req:shop/fr-002#*

#### FR-012: No further reward

`req:currency-exchange/fr-012#1`

An exchange MUST NOT count as spend or activity: it gives no XP and no stitches, and advances no quest, achievement or tournament.

Needs: impl, test

#### FR-013: Usable by everybody

`req:currency-exchange/fr-013#1`

Choosing an amount, the preview and the confirmation MUST work with a keyboard alone and at a width of 320 pixels without scrolling sideways. A changed preview, the result and a refusal MUST be announced to assistive technology.

Needs: impl, test

#### FR-014: Switched off

`req:currency-exchange/fr-014#1`

While an administrator has switched the exchange off, a new exchange MUST be refused with this reason, and the page MUST say so and MUST NOT offer a confirmation. The repetition of an exchange that was carried out before MUST still return its result.

Needs: impl, test, test:currency-exchange/fr-014-page, test:currency-exchange/fr-014-repeated, req:content-management/fr-018#*

#### FR-015: Unknown result

`req:currency-exchange/fr-015#1`

While the page does not know whether an exchange was carried out, it MUST say so and MUST offer only its repetition with the same key, also after the confirmation was closed. Before it offers another exchange, it MUST read balances and history again.

Needs: impl, test, test:currency-exchange/fr-015-closed

### Key Entities

- **Rate**: stitches and beads of one step. The same for everybody.
- **Preview**: a calculation for one amount and the present balances. Is not stored and promises nothing.
- **Exchange**: player, stitches given, beads received, instant, day in UTC, key. Is one transaction of the wallet and final.
- **Daily limit**: the most stitches that one player can exchange on one day. The rest is the limit minus the exchanges of that day.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Limit under pressure

`req:currency-exchange/sc-001#2`

Of 50 simultaneous exchanges of 1000 stitches with different keys on one day, by a player with 50 000 stitches, exactly 5 succeed. The player then has 45 000 stitches and 250 beads more than before.

Needs: test

#### SC-002: Nothing appears or disappears

`req:currency-exchange/sc-002#2`

After 1000 random requests for an exchange, valid, invalid and repeated, the stitches removed are exactly 20 times the beads added, and no player exchanged more than 5000 stitches on one day.

Needs: test

### Outcomes Checked by Hand

- **Understandable comparison**: a person who has not seen the page before can say after reading it what a common item costs and how many beads the same stitches give.

## Assumptions

- Rate and limit are hypotheses of the [economy model](../../docs/design/economy.md) (E12). The limit caps the beads from this source at 500 a day. The simulations of platform quality check them.
- Exchanges appear in the history of the wallet. This feature has no list of its own.
- The preview may be outdated as soon as it is shown, for example because of a purchase in another window. The confirmation is always checked again.
- An exchange never has to be refunded, because it is complete in one step.
- The shop has a fixed price for each rarity, also while no item is for sale.

# Feature Specification: Shop

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Implemented. Review by a person is open

**Input**: The brief of the owner: a collection of avatars, frames and backgrounds, sold only for loyalty points and also granted as rewards of levels.

## Goal and Scope

A player spends stitches on things that only change how they look. The shop sells them, keeps what each player owns, and is the single
entrance for every item that another feature grants.

**In scope**: items and their rules, the starter set, the items for the first levels, the prices, the page of the shop, the purchase, the inventory, granting an item with its
compensation, and accepting items from the content management.

**Out of scope**, with the feature that owns it:

| Subject | Feature |
|---|---|
| Equipping an item and showing it | player-profile |
| Balance of stitches and the ledger | wallet |
| Earning stitches | loyalty, daily-quests, daily-rewards, achievements |
| Turning stitches into beads, and the comparison of both uses | currency-exchange |
| Which level grants which item | progression |
| Reward bundles that contain an item | daily-rewards |
| Editing, drafts, scheduling and pictures of items, and the switch for purchases | content-management |

**Actors**: a guest who looks, a player who buys and collects, an administrator who publishes items through the content management, and other features of the platform that grant items.

## Clarifications

### Session 2026-12-27

- Q: How is the price of an item set? → A: By its rarity alone. An administrator chooses the rarity and never enters an amount (decided by the design, delegated by the owner).
- Q: Which rules of an item can change after its first publication? → A: Texts, pictures and the time of sale. Type, rarity and origin are fixed, because players paid for them (decided by the design, delegated by the owner).
- Q: What happens to an item that a player gets twice? → A: The second grant becomes 500 stitches. A second purchase is refused and costs nothing (decided by the design, delegated by the owner).
- Q: Can items be sold, given away or returned? → A: No. Each of these would be a way to move value between players or to undo a decision (decided by the design, delegated by the owner).
- Q: What does a player own without buying anything? → A: A starter set of three avatars, one frame and one background, which exists without any publication (decided by the design, delegated by the owner).
- Q: What if a price changes while the page is open? → A: The purchase carries the price that the player saw and is refused if it is different now (decided by the design, delegated by the owner).
- Q: Can an item for sale also be the reward of a level? → A: Yes. The compensation covers players who bought it before. An item with the origin "level" is never for sale, so it can only be earned (decided by the design, delegated by the owner).
- Q: Which items do the first levels grant? → A: Twelve items that come with the platform, so that progression works before anybody publishes something (decided by the design, delegated by the owner).
- Q: Does a refused purchase use up its operation? → A: No. A repetition is decided again, for example after the player got the missing stitches (decided by the design, delegated by the owner).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Buy an item (Priority: P1)

A player finds an avatar they like, sees its price and what is left afterwards, confirms, and owns it.

**Why this priority**: It is the purpose of stitches and the reason to collect them.

**Independent Test**: Give a player 1500 stitches, buy a common item twice, and compare balance, ledger and inventory.

**Acceptance Scenarios**:

1. **Given** a player with 1700 stitches, **When** they buy a common item, **Then** they own it, and 200 stitches are left.
2. **Given** a player with 1499 stitches, **When** they try to buy a common item, **Then** nothing changes, and they are told that 1 stitch is missing.
3. **Given** a player who owns the item, **When** they buy it again, **Then** the purchase is refused, and the balance is unchanged.
4. **Given** a purchase whose answer was lost, **When** the browser repeats it, **Then** the player gets the answer of the first purchase and paid once.

---

### User Story 2 - Look around in the shop (Priority: P1)

A visitor sees what is for sale, filters it by type, and understands what they can afford.

**Why this priority**: Nobody buys what they cannot find. It also gives a guest a reason to register.

**Independent Test**: Publish items of all types with past, current and future times of sale and compare the page for a guest and a player.

**Acceptance Scenarios**:

1. **Given** a guest, **When** they open the shop, **Then** they see all items for sale with their prices, and the offer to sign in instead of a purchase.
2. **Given** a player who owns one of three items, **When** they open the shop, **Then** this one is marked as owned, and the others show their price.
3. **Given** an item whose sale starts tomorrow, **When** anybody opens the shop, **Then** it is not listed.
4. **Given** no item for sale, **When** anybody opens the shop, **Then** a friendly sentence says so.

---

### User Story 3 - Receive an item as a reward (Priority: P1)

A player reaches a level that grants an item and has it in their inventory, or gets stitches if they own it already.

**Why this priority**: Levels depend on it, and a reward must never be lost or doubled.

**Independent Test**: Grant the same item from two sources, repeat both, and compare inventory and ledger.

**Acceptance Scenarios**:

1. **Given** a player without the item, **When** a level grants it, **Then** it is in the inventory with its origin.
2. **Given** a player who owns the item from an earlier season, **When** a level grants it, **Then** they get 500 stitches, and still own it once.
3. **Given** a grant that is repeated, **When** it is processed again, **Then** neither inventory nor balance changes.

---

### User Story 4 - Look at the own collection (Priority: P2)

A player sees everything they own, how they got it, and goes from there to their appearance.

**Why this priority**: It gives the collection a home, but items can be used without it.

**Independent Test**: Prepare a player with a bought item, a reward and the starter set and compare the page.

**Acceptance Scenarios**:

1. **Given** a player with one bought item and one reward, **When** they open the collection, **Then** both are listed with day and origin, and the starter set is there as well.
2. **Given** an owned item that was withdrawn from sale, **When** they open the collection, **Then** it is still listed and can be equipped.

---

### User Story 5 - Publish an item (Priority: P2)

An administrator publishes a new item with a rarity and a time of sale, and later takes it out of the shop.

**Why this priority**: The shop grows without a release. The first items can be prepared before.

**Independent Test**: Send a valid item, a changed text, a changed rarity and a withdrawal, and compare the answers and the shop.

**Acceptance Scenarios**:

1. **Given** a valid item, **When** it is published, **Then** it is for sale from the start of its time of sale.
2. **Given** a published item, **When** its rarity is changed, **Then** the change is refused with the reason, and the published item is unchanged.
3. **Given** an item that players own, **When** it is withdrawn, **Then** nobody can buy it any more, and everybody keeps it.

---

### Edge Cases

- The balance is exactly the price: the purchase succeeds and leaves 0 stitches (FR-006).
- Two tabs buy the same item at the same time with different operations: one succeeds, and the other one is refused as owned already, without a debit (FR-010).
- Two tabs buy two different items at the same time and the balance covers one: one succeeds, and the other one is refused (FR-006).
- A purchase and an exchange of stitches run at the same time: together they never spend more than the balance (FR-006).
- The purchase is repeated after its answer was lost: the first answer, one debit (FR-007).
- The same operation is repeated for another item: it is refused as a conflict (FR-007).
- The time of sale ends between opening the dialog and confirming: the purchase is refused, and the item disappears at the next load (FR-005).
- A purchase was made in the time of sale and is repeated after its end: the first answer (FR-007).
- The price shown is not the price now: the purchase is refused and shows the new price (FR-008).
- A level grants an item that is also for sale, in the same moment in which the player buys it. If the purchase is first, the player owns the item and gets 500 stitches. If the grant is first, the purchase is refused without a debit (FR-010).
- A grant that was compensated is repeated: no second compensation (FR-009).
- A grant that gave the item is repeated: the player owns the item now, but gets no compensation for the repetition (FR-009).
- Another feature grants an item of the starter set: it counts as owned and becomes the compensation (FR-009).
- Another feature grants an item that was never accepted: the grant fails completely and visibly, and grants nothing (FR-009).
- A granted item was withdrawn from sale: the grant works as usual (FR-009).
- A blocked player tries to buy: refused, without a debit (FR-006).
- The account is deleted while a purchase runs: the purchase is completed before the deletion, or refused (FR-006, FR-017).
- An item is withdrawn while players wear it: they keep it and wear it on (FR-013).
- Somebody tries to withdraw an item of the starter set: refused (FR-012).
- A publication arrives with an older version, or with the version in force and other content: refused, and the version in force stays (FR-014).
- An administrator switches purchases off while one is processed: this one is completed, and the next one is refused without a debit (FR-018).
- Purchases are switched off and a level grants an item: the grant works as usual (FR-018).
- The content management is down: shop, purchase and inventory work as before (FR-014).
- The picture of an item cannot be loaded: name, type, rarity and price stay readable, and the item can be bought (FR-004).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Items

`req:shop/fr-001#1`

Every item MUST have a name, a description, a picture, one type (avatar, frame or background), one rarity (common, rare or epic) and one origin (shop, level or starter). An item MUST change only the appearance of a player and never a result, a reward or a limit.

Needs: impl, test

#### FR-002: Prices

`req:shop/fr-002#1`

The price of an item MUST follow from its rarity alone: common 1500, rare 5000 and epic 15 000 stitches. No price in beads may exist, and nobody can enter a price for a single item. Every other feature that shows a price MUST get it from here.

Needs: impl, test

#### FR-003: Items for sale

`req:shop/fr-003#1`

An item MUST be for sale exactly while it is published, has the origin "shop" and the clock of the platform is within its time of sale. The start is included and the end is excluded. Without an end it is for sale until it is withdrawn. An item with the origin "level" or "starter" MUST never be for sale.

Needs: impl, test

#### FR-004: Page of the shop

`req:shop/fr-004#1`

Guests and players MUST see all items for sale with picture, name, type, rarity in words, price, and the end of the time of sale if there is one. They MUST be able to filter by type. The item whose sale started last comes first, and equal starts are ordered by name. A player MUST also see their balance of stitches, which items they own, and for each other item whether they can afford it or how many stitches are missing. A guest is offered to sign in instead of buying.

Needs: impl, test, test:shop/fr-004-guest, test:shop/fr-004-empty, test:shop/fr-004-loading

#### FR-005: Decision at the purchase

`req:shop/fr-005#1`

Whether an item is for sale MUST be decided when the purchase is processed, not when the page was loaded. A purchase of an item that is not for sale MUST be refused without a change, with the same answer for an item that is unknown, not yet for sale, no longer for sale or never for sale.

Needs: impl, test, test:shop/fr-005-end

#### FR-006: Purchase

`req:shop/fr-006#1`

An active player MUST be able to buy an item for sale that they do not own. The debit of the price and the ownership MUST happen together or not at all, and the balance MUST never fall below 0. With too few stitches the purchase MUST be refused without a change, and the answer MUST name the number of missing stitches. A blocked or deleted player and a guest MUST be refused.

Needs: impl, test, test:shop/fr-006-exact, test:shop/fr-006-two, test:shop/fr-006-refused, req:wallet/fr-004#*, req:wallet/fr-006#*

#### FR-007: Repeated purchase

`req:shop/fr-007#1`

A repetition of a successful purchase with the same operation MUST give the first answer again and change nothing, also when the item is no longer for sale. The same operation with another item or price MUST be refused as a conflict. A refused purchase leaves no trace, so its repetition is decided again.

Needs: impl, test, test:shop/fr-007-ended, test:shop/fr-007-conflict, test:shop/fr-007-again

#### FR-008: Price that the player saw

`req:shop/fr-008#1`

A purchase MUST carry the price that the player saw. If it is not the current price, the purchase MUST be refused without a change, and the answer MUST name the current price.

Needs: impl, test

#### FR-009: Granting an item

`req:shop/fr-009#1`

Other features MUST be able to grant any accepted item, whatever its origin and time of sale, within their own operation. A player who does not own it gets the item. A player who owns it, or has it through the starter set, gets 500 stitches instead. Each source grants once: a repetition MUST return the first outcome and change nothing. The grant of an item that was never accepted MUST fail together with the operation that contains it.

Needs: impl, test, test:shop/fr-009-given, test:shop/fr-009-compensated, test:shop/fr-009-starter, test:shop/fr-009-unknown, req:wallet/fr-007#*

#### FR-010: One of each item

`req:shop/fr-010#1`

A player MUST own each item at most once, whatever purchases and grants run at the same time. A purchase of an owned item MUST be refused without a debit. If a purchase and a grant of the same item meet, the one that is stored first gives the item. The grant then becomes the compensation of FR-009, or the purchase is refused.

Needs: impl, test, test:shop/fr-010-bought, test:shop/fr-010-granted

#### FR-011: Collection of a player

`req:shop/fr-011#1`

A player MUST see all items they own, grouped by type, each with picture, name, rarity, the day they got it and how: bought, or the reward that granted it. The starter set is listed as well and marked as such. Each item MUST lead to the choice of the appearance. Nobody else can see the collection of a player.

Needs: impl, test

#### FR-012: Starter set

`req:shop/fr-012#1`

The platform MUST contain a starter set of exactly three avatars, one frame and one background from its first start, without any publication, and mark one of each type as the default. Every player owns it without a purchase or a grant. It MUST NOT be possible to withdraw one of its items or to add another one through the content management. Texts and pictures can be changed.

Needs: impl, test, test:shop/fr-012-withdraw

#### FR-013: Lasting ownership

`req:shop/fr-013#1`

An owned item MUST stay with the player when it is withdrawn, when its time of sale ends and when a season ends. System MUST NOT offer a way to sell, return, exchange or give away an item. Only the deletion of the account removes it.

Needs: impl, test

#### FR-014: Accepting items

`req:shop/fr-014#1`

System MUST check every published item completely before it takes effect: all fields of FR-001, known values, a picture with a description in text, and an end of the time of sale that is after its start. The picture of an avatar and of a frame is square with at least 256 pixels on each side, and that of a background is three times as wide as high with a width of at least 1200 pixels. It MUST refuse a field that it does not know, a change of type, rarity or origin of an accepted item, and a version out of order. A refusal MUST name each reason and leave the accepted item in force. An accepted item can be withdrawn and published again, but never deleted.

Needs: impl, test, test:shop/fr-014-version, req:content-management/fr-010#*

#### FR-015: Confirmation

`req:shop/fr-015#1`

The page MUST ask for a confirmation before every purchase, with the item, the price, the balance now and the balance afterwards. While a purchase runs, a second one MUST NOT be possible by the same dialog. After the success the page MUST show the item as owned, the new balance and the way to the choice of the appearance. After a refusal it MUST say why, and what the player can do.

Needs: impl, test, test:shop/fr-015-refused

#### FR-016: Usable for everybody

`req:shop/fr-016#1`

Shop, confirmation and collection MUST be fully usable with a keyboard and at a width of 320 pixels. Rarity, ownership and affordability MUST be recognizable without colour. The confirmation MUST take the focus and give it back when it closes, and the result of a purchase MUST be announced to assistive technology.

Needs: impl, test, test:shop/fr-016-mobile

#### FR-017: Export and deletion

`req:shop/fr-017#1`

The export of an account MUST contain its items with day, origin and price paid. The deletion of an account MUST remove its items. The records of the ledger stay, as the wallet defines.

Needs: impl, test, req:player-identity/fr-016#*, req:player-identity/fr-017#*

#### FR-018: Purchases switched off

`req:shop/fr-018#1`

While an administrator has switched purchases off, every new purchase MUST be refused without a change, and the page MUST say that the shop is closed for a while. Looking at the shop, the collection, grants, and the repetition of a purchase that succeeded MUST work as usual. A purchase that is processed at the moment of the switch is completed.

Needs: impl, test, test:shop/fr-018-running, req:content-management/fr-018#*

#### FR-019: Items for the first levels

`req:shop/fr-019#1`

The platform MUST contain exactly 12 different items with the origin "level" from its first start, without any publication: four of each type, and four common, five rare and three epic ones. Their texts and pictures can be changed through the content management.

Needs: impl, test

### Key Entities

- **Item**: a cosmetic thing with name, description, picture, type, rarity, origin, time of sale and version. Accepted by the platform, edited in the content management. The starter set and the 12 items for the first levels come with the platform.
- **Owned item**: one item of one player with the instant and the source: a purchase, with its price and its record in the ledger, or a grant with its source.
- **Grant**: what one source gave to one player: the item or the compensation. It exists once for each source, so that a repetition finds it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: One item, one debit

`req:shop/sc-001#1`

When 20 purchases of the same item by the same player are sent at the same time with different operations, exactly one succeeds, the balance falls by exactly one price, and the item is owned once.

Needs: test

#### SC-002: Balance and collection agree

`req:shop/sc-002#2`

After every random sequence of purchases, grants, repetitions and publications, at least 200 in an automatic run and 5000 in the complete run of [028 platform-quality](../028-platform-quality/spec.md#fr-001-layers-and-their-moments), the sum of all debits for purchases is the sum of the prices of all bought items, the sum of all compensations is 500 stitches for each compensated grant, no balance is negative, and no item is owned twice.

Needs: test

#### SC-003: No way to a price in beads

`req:shop/sc-003#1`

In all purchases of the tests the balance of beads is unchanged, and no answer of the shop has an amount in beads.

Needs: test

### Outcomes Checked by Hand

- **Clear prices**: five of five test persons can say before the confirmation how many stitches they will have left.

## Assumptions

- The numbers are hypotheses of the economy model. A simulation has not run yet. A price changes only with a release and never for what somebody bought already.
- The wallet books the debit and the compensation in the operation of the shop, refuses a negative balance, and keeps the records.
- Bringing about 20 original items into the shop before the first public use is editorial work, and the pictures do not exist yet. The rules work with any number of items.
- Progression decides which level grants which item, and refuses a track with an item that was never accepted or that belongs to the starter set.
- The 17 pictures of the starter set and of the first level items do not exist yet. They have to be original and be drawn before the implementation is finished.
- There are no sales, discounts, sets, limited quantities, random contents or gifts. The owner did not ask for them.
- Comparing the shop with the exchange into beads is shown by currency-exchange. The shop does not advertise the exchange.

# Feature Specification: Player Identity

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: In implementation. Review by a person is open

**Not implemented yet**: FR-001, FR-002, FR-010, FR-011, FR-012, FR-013, FR-014, FR-016, FR-017, FR-018, FR-019, FR-020, SC-002, SC-003

**Input**: The brief of the owner: accounts with an email address and a password only, a generated nickname, recovery, voluntary
confirmation of the address with a bonus, change of address and password, export and deletion.

## Goal and Scope

A guest becomes a player with two inputs, stays signed in safely, and keeps control over the account and its data.

**In scope**: registration, generated nicknames, sign-in and its sessions, sign-out, recovery and change of the password, confirmation and
change of the address, export, deletion, blocks, sending the emails for all of this, limits against guessing, and the way in which requests
of a browser reach the platform with the identity of the player.

**Out of scope, with the owner**:

| Subject | Owner |
|---|---|
| Amounts of the starting balance and of the bonus, closing of balances | wallet |
| Avatar, public profile, statistics | player-profile |
| Accounts and roles of administrators, the interface for blocking | content-management |
| Paid sessions of a blocked player, length of a paid session | game-sessions |
| Entries of a deleted player in tournaments | tournaments |
| Rankings without blocked and deleted players | leaderboards |
| Navigation, states, theme, accessibility and texts of all pages | app-shell |
| Pages with the privacy policy and the terms | lobby-content |

Sign-in through other services, a second factor, a list of the signed-in devices, a chosen nickname, and the restoration of a deleted account
are not part of the product.

**Actors**: a guest, a player, an administrator who blocks an account, and an operator who watches the sending of emails.

## Clarifications

### Session 2026-12-27

- Q: May registration say that an address is already taken? → A: Yes, with `email_taken`. A person who forgot the account needs to know it. The price is that somebody can test addresses, which the limit for registrations slows down (decided by the design, delegated by the owner).
- Q: Does opening a link in an email change something at once? → A: No. The page behind it has a button. Programs that check emails open links, and would otherwise confirm an address or use up a link (decided by the design, delegated by the owner).
- Q: Is a player signed in after the password was reset? → A: No. The player signs in with the new password. A link in an email never signs anybody in (decided by the design, delegated by the owner).
- Q: Does a password reset confirm the address? → A: No. Only the link for confirmation and the link for a change of the address do (decided by the design, delegated by the owner).
- Q: When does the old address get its notice about a change? → A: When the change is requested, so that the owner of the account can still stop it by changing the password (decided by the design, delegated by the owner).
- Q: Does a blocked player see the reason? → A: No. The player sees that the account is blocked and until when. The reason is written for administrators (decided by the design, delegated by the owner).
- Q: Can a blocked player export or delete the account? → A: Not without a sign-in, so not while the block lasts. Otherwise a deletion would end the block (decided by the design, delegated by the owner).
- Q: Does a new link for a password reset make the earlier ones useless? → A: No, emails can arrive in another order. Using one of them makes all others useless (decided by the design, delegated by the owner).
- Q: May an address contain letters outside of ASCII? → A: No. Few providers offer such addresses, and similar letters would allow two addresses that look the same (decided by the design, delegated by the owner).
- Q: What happens to a sign-in when the store for the limits is lost? → A: It works, with limits that each process counts for itself (decided by the design, delegated by the owner).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Create an account (Priority: P1)

A guest enters an email address and a password and is a player at once, with a nickname and beads to play with.

**Why this priority**: Everything of value belongs to an account.

**Independent Test**: Register with two inputs, and read the account, its nickname and its balance.

**Acceptance Scenarios**:

1. **Given** a guest, **When** they send a free address and a valid password, **Then** they are signed in, have a nickname such as `WoollyOtter4821`, and own the starting balance.
2. **Given** an address of an existing account in other letter case, **When** a guest registers with it, **Then** the answer is `email_taken` and nothing is created.
3. **Given** a registration whose answer got lost, **When** the browser repeats it with the same key, **Then** the same account answers and the starting balance exists once.
4. **Given** a password with 9 characters, **When** a guest registers, **Then** the form names the rule, keeps the address and creates nothing.

---

### User Story 2 - Sign in and out (Priority: P1)

A player comes back, signs in, stays signed in on this device, and can end this whenever they like.

**Why this priority**: An account without a way back is worth nothing.

**Independent Test**: Sign in from two browsers, sign out everywhere in one, and use the other.

**Acceptance Scenarios**:

1. **Given** a player, **When** they sign in with the right password, **Then** they return to the page of the platform from which they came, as this player.
2. **Given** a wrong password or an unknown address, **When** somebody signs in, **Then** both get the same answer.
3. **Given** two signed-in browsers, **When** the player signs out everywhere in one, **Then** the next request of the other is one of a guest.
4. **Given** a page of a foreign site, **When** it sends a request that changes something, **Then** the platform refuses it and nothing changes.

---

### User Story 3 - Get back into the account (Priority: P1)

A player who forgot the password sets a new one with a link in an email.

**Why this priority**: Without it, a forgotten password is the loss of everything that was earned.

**Independent Test**: Request a link, set a new password, and try the old password, the old sessions and the link again.

**Acceptance Scenarios**:

1. **Given** an account, **When** its address is entered, **Then** an email with a link arrives.
2. **Given** an address without an account, **When** it is entered, **Then** the page shows the same answer and no email is sent.
3. **Given** a valid link, **When** a new password is set, **Then** all sign-in sessions end, and only the new password works.
4. **Given** a used or expired link, **When** it is used, **Then** the password is unchanged and the page offers a new link.

---

### User Story 4 - Confirm the address (Priority: P2)

A player confirms the address when they like, and gets a bonus for it once.

**Why this priority**: It makes recovery reliable, but playing works without it.

**Independent Test**: Open the link twice, change the address, confirm again, and count the bonus.

**Acceptance Scenarios**:

1. **Given** an unconfirmed player, **When** they play, **Then** nothing is withheld because of the missing confirmation.
2. **Given** a valid link, **When** the player confirms, **Then** the address is confirmed and the bonus is in the wallet.
3. **Given** a confirmed address, **When** the link is used again, **Then** the page says that it is already confirmed, and the balance is unchanged.

---

### User Story 5 - Change password and address (Priority: P2)

A player replaces the password or the address of the account.

**Why this priority**: It is needed after a leak or with a new mailbox, but seldom.

**Independent Test**: Change both, and compare which address, password and sessions work before and after.

**Acceptance Scenarios**:

1. **Given** two signed-in browsers, **When** the password is changed in one, **Then** this one stays signed in and the other is signed out.
2. **Given** a requested change of the address, **When** the new address is not confirmed, **Then** the old address stays in force.
3. **Given** a requested change, **When** the link in the new mailbox is confirmed, **Then** the new address signs in and the old one no longer does.

---

### User Story 6 - Take the data or leave (Priority: P2)

A player downloads everything that the platform stores about them, or deletes the account for good.

**Why this priority**: It is a right of the player, and every later module has to follow it.

**Independent Test**: Export an account with data in several modules, delete it, and search the stored data for the address and the nickname.

**Acceptance Scenarios**:

1. **Given** a player with sessions, items and transactions, **When** they export, **Then** one file contains all of them and no secret.
2. **Given** a player without an open paid session, **When** they delete the account with the password, **Then** it is gone at once and the address is free again.
3. **Given** an open paid session, **When** the player deletes the account, **Then** the answer is `open_game_session` and nothing changes.

---

### User Story 7 - Block an account (Priority: P3)

An administrator keeps a player away from the platform, for a time or until further notice.

**Why this priority**: It protects the others, but is only needed when somebody misbehaves.

**Independent Test**: Block a signed-in player with an end, and try to sign in before and after it.

**Acceptance Scenarios**:

1. **Given** a signed-in player, **When** an administrator blocks the account, **Then** all sign-in sessions end.
2. **Given** a blocked account, **When** the right password is entered, **Then** the answer is `account_blocked` with the end of the block.
3. **Given** a block with an end, **When** the end has passed, **Then** the player can sign in without help.

---

### Edge Cases

- The registration is switched off while a guest fills in the form: `part_closed`, the form keeps the address, and players can still sign in (FR-001).
- Two guests register the same address at the same time: one account exists, and the other guest gets `email_taken` (FR-003).
- A registration fails after the account was written, for example at the starting balance: nothing remains of it, and the address is free (FR-002).
- A registration is repeated with the same key and another address or password: `idempotency_conflict` (FR-002).
- The address has spaces around it, capital letters or 254 characters: spaces are removed, case is ignored, 254 is allowed and 255 refused (FR-003).
- The password has exactly 10 or 128 characters, spaces, or letters outside of the Latin alphabet: allowed. Nothing is cut off (FR-004).
- All 10 generated nicknames are taken: the registration fails as `unavailable`, and nothing is created (FR-005).
- A sign-in session is used on day 29, again on day 58, again on day 87, and then on day 90: the last request is refused (FR-006).
- Somebody signs in while the browser already has a sign-in session: the new one replaces it, and the old one no longer works (FR-006).
- A tab still waits for an answer to the old session when another tab signs in: the new session stays (FR-007).
- A player signs out in one tab while another tab shows the wallet: the other tab loads again as that of a guest (FR-021).
- A session is ended on another device: the open page notices it with its next request (FR-021).
- The address to return to after a sign-in belongs to another site: the player arrives in the lobby (FR-006).
- A request that changes something has no origin or another port in it: refused (FR-008).
- A browser asks for an interface that is only meant for the Game Server or the CMS: `not_found` (FR-008).
- Sign-out is repeated, or happens after the session has expired: it succeeds, and the browser is a guest (FR-009).
- Two links for a reset are requested and the older one is used: it works, and the newer one no longer does (FR-010).
- One link for a reset is used twice at the same time: one new password is set, and the other request is refused (FR-010).
- The current password is wrong in a change of password or address, or in a deletion: `invalid_credentials`, and nothing changes (FR-011, FR-014, FR-017).
- The same link for confirmation is used twice at the same time: one bonus (FR-012, FR-013).
- An address is confirmed, changed, and the new one confirmed: no second bonus (FR-013).
- An address is changed before it was ever confirmed: opening the link in the new mailbox brings the bonus (FR-013, FR-014).
- Two accounts request the same new address, and both confirm: the first one gets it, the other one keeps its old address and gets `email_taken` (FR-014).
- Somebody requests a second change of the address before the first is confirmed: only the link of the second one works (FR-014).
- The mail server is unavailable: registration works, and the email follows when the server is back (FR-015).
- The mail server is unavailable for longer than a link would be useful: the email is given up, an operator sees it, and the player can request a new one (FR-015).
- One module cannot deliver its data for an export: the export fails as a whole, never with a gap (FR-016).
- A paid session starts while the account is being deleted: one of the two is refused, never both done (FR-017).
- A deletion is requested in one browser while another is signed in: the other one is a guest at its next request (FR-017).
- A player deletes the account while an email is waiting: the email is not sent (FR-018).
- An account is blocked while its paid session is running: the session ends and is settled as usual, but the player can buy nothing more (FR-019).
- The end of a block is the present instant or earlier: refused, and the account is not blocked (FR-019).
- An account is blocked a second time: the new end and reason apply, and both blocks stay in the record (FR-019).
- A sixth wrong password within 15 minutes, followed by the right one: `rate_limited`, with the time to wait (FR-020).
- The answer of the tenth registration of a network address is lost, and the browser repeats it: the account answers, not the limit (FR-020).
- The database is down while a browser repeats a registration many times: the limit is not used up (FR-020).
- The store for the limits is empty or down: sign-in works, and the limits count again from zero (FR-020).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Registration with two inputs

`req:player-identity/fr-001#1`

A guest MUST be able to create an account with an email address and a password as the only inputs, and MUST be signed in as this player afterwards. The rule of FR-006 for the page to return to applies here as well. While an administrator has switched the registration off, it MUST be refused with `part_closed`, and nothing else in this feature may change.

Needs: impl, test, test:player-identity/fr-001-closed, test:player-identity/fr-001-pending, req:content-management/fr-018#*

#### FR-002: Complete account or none

`req:player-identity/fr-002#1`

The account, its nickname, its wallet and its starting balance MUST be created together or not at all. A registration that is repeated with the same key and the same inputs within 24 hours MUST return the same account with a new sign-in session, without a second starting balance. The same key with other inputs MUST be refused with `idempotency_conflict`.

Needs: impl, test, test:player-identity/fr-002-replay, test:player-identity/fr-002-rollback

#### FR-003: One account for each address

`req:player-identity/fr-003#1`

An address MUST belong to at most one account. Spaces around it and the case of its letters MUST NOT make a difference. An address without a valid form, with a character outside of ASCII or with more than 254 characters MUST be refused. A registration with an address that is taken MUST be refused with `email_taken`.

Needs: impl, test, test:player-identity/fr-003-form

#### FR-004: Rules for passwords

`req:player-identity/fr-004#1`

Wherever a password is set, it MUST have 10 to 128 characters, and MUST be refused if it is on the list of common passwords of the platform or equal to the address of the account, ignoring case. The answer MUST name the broken rule. A password MUST only be stored in a form from which it cannot be read, and MUST NOT appear in logs or error reports.

Needs: impl, test, test:player-identity/fr-004-form

#### FR-005: Generated nickname

`req:player-identity/fr-005#1`

Each account MUST get a nickname of two words from English lists of the platform and four digits, with at most 24 characters. It MUST differ from the nickname of every other account, ignoring case. After 10 generated nicknames that are taken, the registration MUST fail with `unavailable`. A nickname MUST NOT be changeable by the player.

Needs: impl, test, test:player-identity/fr-005-exhausted

#### FR-006: Sign-in

`req:player-identity/fr-006#1`

A player MUST be able to sign in with address and password. An unknown address and a wrong password MUST give the same answer, `invalid_credentials`, after the same kind of work. A sign-in session MUST end 30 days after its last use and at the latest 90 days after the sign-in. The use of a session MUST be recorded at least once an hour while it is used. After the sign-in, the player MUST return to the page they came from only if it belongs to the platform, and otherwise to the lobby.

Needs: impl, test, test:player-identity/fr-006-lifetime, test:player-identity/fr-006-return, test:player-identity/fr-006-required

#### FR-007: Protected sign-in session

`req:player-identity/fr-007#1`

The proof of a sign-in session MUST have at least 256 random bits, MUST NOT be readable by scripts of a page, and MUST only be sent by the browser to the address of the platform itself, never to the origin of a game. The platform MUST NOT store it in a form that can be used to sign in. A session that is expired, ended or unknown MUST be treated as that of a guest. The late answer to a request with an old session MUST NOT end a newer one in the same browser, unless the request was a sign-out, a reset of the password or a deletion.

Needs: impl, test, test:player-identity/fr-007-store, test:player-identity/fr-007-late

#### FR-008: Requests from the platform only

`req:player-identity/fr-008#1`

Requests of a browser with the identity of a player MUST go through the address of the platform. A request that changes something MUST be refused with `forbidden` before it has any effect, unless its origin is exactly that of the platform. Interfaces for the Game Server and the CMS MUST NOT be reachable this way.

Needs: impl, test, test:player-identity/fr-008-origin, test:player-identity/fr-008-gateway

#### FR-009: Sign-out

`req:player-identity/fr-009#1`

A player MUST be able to end the sign-in session of this browser, and to end all sign-in sessions of the account. An ended session MUST NOT be accepted by any request that starts afterwards. Repeating a sign-out MUST succeed.

Needs: impl, test

#### FR-010: Reset of a forgotten password

`req:player-identity/fr-010#1`

Anybody MUST be able to request a link for a new password for an address. The answer MUST be the same whether an account exists or not, and only an existing account gets an email. A link MUST work once and for 60 minutes after it was sent. Setting the new password MUST end all sign-in sessions, make all other links for a reset of this account useless and cancel a change of the address that is not confirmed yet, and MUST NOT sign the player in.

Needs: impl, test, test:player-identity/fr-010-race, test:player-identity/fr-010-page

#### FR-011: Change of the password

`req:player-identity/fr-011#1`

A signed-in player MUST be able to set a new password by entering the current one. This MUST end all other sign-in sessions of the account, make open links for a reset useless and cancel a change of the address that is not confirmed yet. The session in which the change was made MUST stay.

Needs: impl, test

#### FR-012: Voluntary confirmation of the address

`req:player-identity/fr-012#1`

After the registration and on request of the player, an email with a link for confirmation MUST be sent to the address. The link MUST work for 24 hours after it was sent, on any device and without a sign-in. Opening the page behind it MUST change nothing until the visitor confirms there. A link for an address that is already confirmed MUST lead to the statement that it is confirmed, for at least 30 days after the link was made. Nothing in the product may require a confirmed address, apart from the bonus.

Needs: impl, test, test:player-identity/fr-012-page

#### FR-013: Bonus once for each account

`req:player-identity/fr-013#1`

The first confirmation of an address of an account MUST grant the bonus of the wallet in the same step. An account MUST NOT get this bonus a second time, whatever address is confirmed later and however often.

Needs: impl, test, test:player-identity/fr-013-change, req:wallet/fr-009#*

#### FR-014: Change of the address

`req:player-identity/fr-014#1`

A signed-in player MUST be able to request a new address by entering the current password. The new address MUST only take effect after it was confirmed through a link that was sent to it and works once and for 24 hours after it was sent. The old address MUST get a notice when the change is requested. The confirmation MUST count as a confirmation of the address and make links that were sent to the old one useless. A newer request MUST replace an older one. An address that another account has by then MUST be refused with `email_taken`.

Needs: impl, test, test:player-identity/fr-014-taken

#### FR-015: Durable emails

`req:player-identity/fr-015#1`

An email MUST be recorded together with the change that causes it, and MUST survive a restart. The answer to the player MUST NOT wait for the mail server or depend on it. A failed attempt MUST be repeated until the email is accepted, or until its link would be useless: 60 minutes after the request for a reset, and 24 hours for all others. An email that is given up MUST be visible to an operator without its content. The content of a link MUST NOT appear in logs or error reports.

Needs: impl, test, test:player-identity/fr-015-outage

#### FR-016: Export

`req:player-identity/fr-016#1`

A signed-in player MUST be able to download one file in JSON with all data that any module stores about the account, as of one moment. It MUST NOT contain the stored form of a password, proofs of sessions, links, or the reason and the author of a block, entries of the audit of administrators, or technical records of refused reports of a game. If the data of one module is missing, the export MUST fail as a whole.

Needs: impl, test, test:player-identity/fr-016-incomplete

#### FR-017: Deletion

`req:player-identity/fr-017#1`

A signed-in player MUST be able to delete the account by entering the password, after a page has said what is lost. While a paid session is open, the deletion MUST be refused with `open_game_session`. Any other module MUST be able to refuse it with a code of its own in the same way. Otherwise it MUST take effect at once and in every module together, end all sign-in sessions, and MUST NOT be reversible.

Needs: impl, test, test:player-identity/fr-017-race, test:player-identity/fr-017-page

#### FR-018: What remains after a deletion

`req:player-identity/fr-018#1`

A deletion MUST remove the address, the nickname, the password, all links, waiting emails and all personal data of other modules. Only records that explain the movement of value, the results of others and the actions of administrators may stay, the latter without their reason, under an identifier that leads to no person. Wherever such a record is shown, the name MUST be "Former player". The address MUST be free for a new account. The page of the deletion MUST say that backups contain the data until they expire.

Needs: impl, test

#### FR-019: Blocked accounts

`req:player-identity/fr-019#1`

An administrator with the permission for it MUST be able to block an account with a reason of 10 to 500 characters and an optional end, and to lift the block with a reason of the same length. A block MUST end all sign-in sessions in the same step. While it lasts, no public view may show the account. While it lasts, a sign-in with the right password MUST be refused with `account_blocked` and the end of the block, and every operation of the account that spends or grants something on request of the player MUST be refused. A block with an end MUST stop by itself at this instant. An end that is not in the future MUST be refused with `invalid_request`, without any effect. A new block MUST replace one that is in force. Each block and its lifting MUST be recorded with its author and time.

Needs: impl, test, test:player-identity/fr-019-end, test:player-identity/fr-019-past

#### FR-020: Limits against guessing

`req:player-identity/fr-020#1`

Attempts beyond these limits MUST be refused with `rate_limited` and the time to wait, before a password is checked or an email is recorded:

| Attempt | Limit |
|---|---|
| Failed sign-ins for the same address from the same network address | 5 in 15 minutes |
| Failed sign-ins from the same network address | 50 in 15 minutes |
| Registrations from the same network address, also refused ones, with the exceptions below | 10 in 60 minutes |
| Requests for a reset for the same address, with or without an account | 3 in 60 minutes |
| Requests for a reset from the same network address | 10 in 60 minutes |
| Emails for confirmation or change of the address for the same account | 3 in 60 minutes |
| Wrong current passwords of the same signed-in account | 5 in 15 minutes |
| Exports of the same account | 5 in 60 minutes |

A repetition of a registration that was carried out, with the same key and the same inputs, MUST NOT count and MUST NOT be refused because of the limit for registrations. With other inputs it MUST count as a failed sign-in. A registration that is answered with `unavailable` MUST NOT count.

If the store of the counters is unavailable, all these operations MUST go on with the same limits, counted by the running process alone.

Needs: impl, test, test:player-identity/fr-020-store, test:player-identity/fr-020-repeat

#### FR-021: Change of the player in an open browser

`req:player-identity/fr-021#1`

When a sign-in session starts or ends in a browser, no open page of the platform in this browser may go on showing data of the player before, or show data of a player to a guest. Every open page MUST remove such data at once and load again. When a session was ended elsewhere, a page MUST do the same with the first answer that treats it as the page of a guest. The mark by which pages notice the change MUST NOT say anything about the account.

Needs: impl, test, test:player-identity/fr-021-elsewhere

### Key Entities

- **Account**: One player, with an identifier that is never shown, an address and whether it is confirmed, a nickname, the time of the
  registration, and a state: active, or deleted. An account is blocked while a block is in force.
- **Password**: Belongs to one account. Only its protected form exists.
- **Sign-in session**: The proof that a browser belongs to a player, with the time of the sign-in, the last use and the end.
- **Link**: A secret with one purpose (reset, confirmation, change of the address), one account, one address, an end and the time of its use.
- **Email**: A message that waits, was accepted by the mail server, or was given up.
- **Block**: A reason, an author, a start, an optional end, and the lifting with its author.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Registration for everybody

`req:player-identity/sc-001#1`

On a page 320 pixels wide, and with a keyboard alone, a guest gets from the start page to the lobby as a signed-in player by filling in exactly two fields.

Needs: test

#### SC-002: No personal data after a deletion

`req:player-identity/sc-002#1`

After the deletion of an account with data in every module, a search through all stored data of the platform finds neither its address nor its nickname, and the sum of all balances in each currency is still zero over all accounts of the ledger.

Needs: test

#### SC-003: One account under pressure

`req:player-identity/sc-003#1`

20 simultaneous registrations with the same address leave exactly one account, one nickname, one wallet and one starting balance.

Needs: test

#### SC-004: Loss of the ephemeral store

`req:player-identity/sc-004#1`

After the ephemeral store lost all its data, and also while it is down, a signed-in player is still signed in, and another one can sign in.

Needs: test

### Outcomes Checked by Hand

- **Delivery**: with the real mail server, an email arrives in the inbox, not in the spam folder, of three large mail providers within 2 minutes.
- **Words**: a person has read both lists of words for nicknames, and no combination is insulting.

## Assumptions

- The owner provides a mail server with a sender address on the domain of the platform, and its records in DNS. Without it, everything works
  except for the recovery, the confirmation and the change of the address.
- A person can have several accounts. The product does not try to detect this, and a new account after a deletion gets a starting balance like
  every other. The economy names this as a known weakness.
- The limits for sign-ins do not stop an attack on one address from very many networks. A limit for the address alone would let anybody lock a
  player out. The rules for passwords are the protection against it.
- A blocked player who wants the data or the deletion turns to the owner, who decides about lifting the block.
- After a recovery from a backup, a deletion that is newer than the backup is lost like every other change, and the player has to repeat it.
  The time that backups are kept belongs to production-infrastructure.
- Other modules deliver, delete and keep their data as this specification says. Each of them names its own records.
- The owner is responsible for the texts of the privacy policy and the terms. The form for the registration links to both.

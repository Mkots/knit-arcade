# Feature Specification: Content Management and Administration

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: In implementation. Review by a person is open

**Input**: The brief of the owner: administrators manage all content and the operation of the arcade in Payload CMS 4, with configurable
roles, an audit, drafts, scheduled publication, and the history of transactions and sessions.

## Goal and Scope

Administrators prepare content without a release, decide when it goes live, and help players. Each action names the person who did it.

The CMS holds drafts. The Platform API decides what is in force, as [foundations.md](../../docs/design/foundations.md#definitions-from-the-cms) says.

**In scope**: accounts, roles and permissions of administrators, drafts, publication and scheduling, media, commands and queries for the
operation, switches, and the audit.

**Out of scope, with the owner of the rule**:

| Subject | Feature |
|---|---|
| Effect of a block on a player | 003 player-identity |
| Rules and fields of a game in the catalog | 005 game-catalog |
| Limits and posting of a balance adjustment | 008 wallet |
| Rules and fields of level tracks, achievements, quests, calendars, items, tournaments and seasons | 011, 012, 013, 014, 015, 021, 026 |
| Choice, layout and preview of banners, promotions and pages | 024 lobby-content |
| Numbers of the [economy](../../docs/design/economy.md) | Code of the feature that owns each number. Nobody edits them here |

## Actors

- **Administrator**: a person with an account in the CMS. What they may do follows from their roles.
- **Owner role**: the administrators who may do everything, including the management of other owners.
- **Operator of the server**: creates the first administrator. Has no other part in this feature.
- **Player**: never uses the CMS, but sees what was published and feels the effect of commands.

## Clarifications

### Session 2026-12-27

- Q: Does an administrator use a player account? → A: No. The two kinds of accounts share nothing. (decided by the design, delegated by the owner)
- Q: How do administrators get their first password? → A: Through a single-use link that the inviting administrator hands over. The CMS sends no email. (decided by the design, delegated by the owner)
- Q: Is a second factor required at the sign-in? → A: Not in this feature. It is a known limit, see the assumptions. (decided by the design, delegated by the owner)
- Q: Which version does a scheduled publication send? → A: The one that was chosen when it was scheduled. Later drafts need their own schedule. (decided by the design, delegated by the owner)
- Q: Whose rights count for a scheduled publication? → A: Those of the administrator who scheduled it, checked again when it runs. (decided by the design, delegated by the owner)
- Q: May two administrators be required for one action? → A: No. The audit and the separate permission to publish are enough for a small team. (decided by the design, delegated by the owner)
- Q: Which start role may adjust balances? → A: Only Owner. Another role gets it by an explicit change. (decided by the design, delegated by the owner)
- Q: Does the right to read wallets include the right to correct them? → A: No, and not the other way round. They are two permissions. (decided by the design, delegated by the owner)
- Q: Which published documents can be withdrawn? → A: Banners, promotions, pages, achievements and items. Games are hidden or retired, tournaments are cancelled, kinds of quests are switched off, and the others are replaced by a newer version. (decided by the design, delegated by the owner)
- Q: How do the items, achievements and other definitions that the platform ships with get into the CMS? → A: An administrator takes them over with one action, as drafts with the accepted version. (decided by the design, delegated by the owner)
- Q: Can an uploaded picture be secret until its publication? → A: No. Its address cannot be guessed, but whoever has it can open the picture. The form for uploads says so. (decided by the design, delegated by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Publish content safely (Priority: P1)

An editor changes a draft, publishes it, and sees whether the platform accepted it.

**Why this priority**: Every other feature with content depends on this path.

**Independent Test**: Publish one valid and one invalid definition, and compare what players see with the answers at the documents.

**Acceptance Scenarios**:

1. **Given** a published item, **When** an editor saves a draft with a new text, **Then** players still see the old text.
2. **Given** a valid draft, **When** an administrator with the right publishes it, **Then** the document says "accepted" with its version, and players see it.
3. **Given** a draft that breaks a rule of its feature, **When** it is published, **Then** the document names each reason, and players still see the version before.
4. **Given** the platform does not answer, **When** a draft is published, **Then** the document says that the result is open, and the same version is sent again.

---

### User Story 2 - Give each administrator only the rights they need (Priority: P1)

An owner invites administrators and gives them roles, and can change what a role may do.

**Why this priority**: Without rights nobody but one person can safely use the CMS.

**Independent Test**: Sign in with each start role and try every action, in the interface and with direct requests.

**Acceptance Scenarios**:

1. **Given** an administrator with the role Editor, **When** they send a request to adjust a balance, **Then** it is refused and nothing changes.
2. **Given** a role, **When** an owner removes a permission from it, **Then** the next action of its administrators that needs it is refused.
3. **Given** one active owner, **When** somebody tries to deactivate them, **Then** it is refused with the reason.
4. **Given** a signed-in player, **When** they open the CMS, **Then** they see its sign-in and get no access.

---

### User Story 3 - Help a player (Priority: P1)

Support finds a player, reads the history of their transactions and sessions, and acts with a reason.

**Why this priority**: Questions about balances and misuse come with the first players.

**Independent Test**: Find a prepared player, compare the history with the platform, block them, and look at the audit.

**Acceptance Scenarios**:

1. **Given** the exact nickname of a player, **When** support searches for it, **Then** they see the state of the account and both balances.
2. **Given** a player with 120 transactions, **When** support opens the history, **Then** they see the latest 50 and can load older ones.
3. **Given** an administrator with the right, **When** they adjust a balance with a reason, **Then** the new balance is shown, and the change is in the history once.
4. **Given** a lost answer, **When** the same adjustment is sent again, **Then** the balance changes only once.

---

### User Story 4 - Schedule a publication (Priority: P2)

An editor prepares a campaign and chooses when it goes live and when it ends.

**Why this priority**: Campaigns start at night and on weekends. Publishing by hand works until then.

**Independent Test**: Schedule a publication and a withdrawal, move the clock, and look at what players get.

**Acceptance Scenarios**:

1. **Given** a publication scheduled for 18:00 UTC, **When** 18:00 has passed, **Then** it is in force by 18:01.
2. **Given** a scheduled publication, **When** its administrator is deactivated before the time, **Then** nothing is published, and the document says why.
3. **Given** a scheduled publication, **When** an administrator cancels it before its time, **Then** nothing happens at that time.

---

### User Story 5 - Stop a part of the arcade (Priority: P2)

A game operator switches a part off after a problem and on again later, without a release.

**Why this priority**: It limits damage while a defect is being fixed.

**Independent Test**: Switch each part off, try to start its action as a player, and finish an action that began before.

**Acceptance Scenarios**:

1. **Given** a running paid session, **When** paid sessions are switched off, **Then** it is settled normally, and a new one is refused without a charge.
2. **Given** a part that is off, **When** an operator switches it on, **Then** players can use it within 5 seconds.

---

### User Story 6 - Find out who did what (Priority: P2)

An auditor reads which administrator did something, when, why and with which result.

**Why this priority**: Rights over the value of players need control, but nothing depends on it to work.

**Independent Test**: Carry out one action of each kind, one of them refused, and find all of them in the audit.

**Acceptance Scenarios**:

1. **Given** an adjustment of a balance, **When** an auditor filters by its player, **Then** they see administrator, time, reason, amount and result.
2. **Given** an entry of the audit, **When** an owner tries to change or delete it, **Then** there is no way to do so.

---

### Edge Cases

- A player opens the CMS with their sign-in of the platform: no access (FR-001).
- The fifth wrong password in a row is entered, and then the right one: refused for 15 minutes with the same text (FR-002).
- An administrator is deactivated while signed in: their next request is refused (FR-003).
- The link of an invitation is opened a second time or after 24 hours: refused, a new one is needed (FR-003).
- A permission is removed between opening a form and sending it: refused, the input stays in the form (FR-004).
- An administrator tries to give a role a permission they do not have: refused (FR-005).
- Two owners deactivate each other at the same time: one of them stays (FR-006).
- A draft lacks fields that a publication needs: it can be saved and not published (FR-007).
- Two administrators edit the same document: the second save is refused, and their input is not lost (FR-008).
- The platform is down during a publication: the version stays "sending" and is repeated (FR-009).
- A second version is published while the first one has no answer: it waits until the first one is decided (FR-009).
- An answer is lost after the platform accepted a version: the repetition gets the same answer (FR-010).
- An older version arrives after a newer one: it is refused, the newer one stays in force (FR-010).
- A newer version is published by hand before an older scheduled one runs: the older one is not sent and marked as outdated (FR-011).
- The CMS is off at the scheduled time: the publication runs within 60 seconds after its return (FR-011).
- The platform is down for more than 24 hours after a scheduled time: the publication is marked as failed (FR-011).
- Such a publication was accepted before the answers stopped: it is shown as accepted as soon as the platform answers again (FR-011).
- The end of a schedule is not after its start, or lies in the past: refused when it is entered (FR-011).
- A request contains an amount that nobody may edit: refused, also when it does not come from the interface (FR-013).
- A proof is copied and used after its 60 seconds, or for another action: refused (FR-014).
- An administrator clicks twice on the button of a command: it has one effect (FR-015).
- A reason has 9 or 501 characters: refused before anything changes (FR-015).
- A player was deleted: the search by nickname finds nothing, and their old transactions are found by the account identifier (FR-016, FR-017).
- An administrator may adjust balances and not read them: they see neither balances nor transactions, only the new balance after their adjustment (FR-016, FR-017).
- A player has no transactions or sessions: the view says so (FR-017).
- An exchange is the last transaction of a page: both of its movements are on this page (FR-017).
- The platform is down while a history is opened: the CMS names the failure, offers to repeat, and shows no old numbers as current (FR-017).
- A part is switched off between opening its page and the action of a player: the action is refused without a charge (FR-018).
- A file has the ending of a picture and another content: refused (FR-019).
- A picture that is used in a published version is deleted: refused, and the places that use it are named (FR-019).
- The picture of a withdrawn item is deleted: refused, because owners still see it (FR-019).
- A picture is 639 pixels wide: it is stored without a smaller version (FR-022).
- A picture has a right header and is cut off behind it: refused, and nothing is stored (FR-022).
- A phone shows a picture that was uploaded before smaller versions existed: it loads the picture itself (FR-023).
- An item that the platform ships with gets a new text only: accepted with its old picture (FR-012).
- A command is refused by the platform: it is in the audit with its reason (FR-020).
- An older version arrives and is refused: it is in the audit (FR-020).
- The cancelling of a tournament cannot be carried out for the moment: nothing is recorded for it, and the same command can succeed later (FR-015).
- A player with a block and an adjustment deletes the account: the entries stay, and their reasons are gone (FR-021).
- The deletion of an account fails at a later step: the reasons are still there (FR-021).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Separate accounts of administrators

`req:content-management/fr-001#1`

Administrators MUST have accounts of their own, which share neither record, credentials nor sign-in with the accounts of players. Nobody can register as an administrator. The first administrator is created by the operator of the server, and only while no administrator exists.

Needs: impl, test, test:content-management/fr-001-player

#### FR-002: Sign-in of administrators

`req:content-management/fr-002#1`

An administrator MUST sign in with an email address and a password of at least 12 characters, and MUST be signed out 8 hours after the sign-in. After 5 wrong passwords in a row, the account MUST refuse every sign-in for 15 minutes. A refused sign-in MUST show the same text for an unknown address, a wrong password, and a locked or deactivated account.

Needs: impl, test, test:content-management/fr-002-lock

#### FR-003: Invitation and deactivation

`req:content-management/fr-003#1`

An administrator with the permission `administrators.manage` MUST be able to create an administrator, to issue a link for setting the password, and to deactivate and reactivate an administrator. The link MUST work once and for at most 24 hours. A deactivation MUST take effect with the next request of the deactivated person. An administrator who has acted MUST NOT be deleted, so that the audit keeps their name.

Needs: impl, test, test:content-management/fr-003-deactivated

#### FR-004: Closed list of permissions

`req:content-management/fr-004#1`

Each action MUST need exactly the permission that the [table below](#permissions-and-start-roles) names, and MUST be refused without it, whether it comes from the interface or from a direct request. Every signed-in administrator may read documents and drafts. A permission that is not in the table cannot exist.

Needs: impl, test

#### FR-005: Configurable roles

`req:content-management/fr-005#1`

A role MUST be a named set of permissions that an administrator with the permission `roles.manage` can create, change, and delete while nobody has it. An administrator can have several roles and has the permissions of all of them. Nobody MUST be able to give a permission that they do not have, or to change their own roles. The five roles of the [table below](#permissions-and-start-roles) exist from the start.

Needs: impl, test

#### FR-006: Protected owner role

`req:content-management/fr-006#1`

The role Owner MUST always have every permission, and MUST NOT be changed or deleted. Only an owner may give or take this role, deactivate an owner, or issue a link for the password of an owner. At least one active owner MUST exist at all times, also when two changes happen at once.

Needs: impl, test, test:content-management/fr-006-concurrent

#### FR-007: Drafts and earlier versions

`req:content-management/fr-007#1`

Saving a document MUST create a new version with the next higher number, its author and its time, and MUST NOT change what players see. A draft can be incomplete. At least the latest 100 versions of a document and the one in force MUST be kept, and an administrator MUST be able to make an earlier one the new draft.

Needs: impl, test

#### FR-008: Editing at the same time

`req:content-management/fr-008#1`

A save that is based on another version than the latest one MUST be refused. The administrator MUST see who saved the latest version and when, and MUST keep their input.

Needs: impl, test, test:content-management/fr-008-input

#### FR-009: Publication with a visible result

`req:content-management/fr-009#1`

Publishing MUST send the chosen version to the platform, and the document MUST show one of these states with version and time: waiting, sending, accepted, refused, withdrawn, and for the cases of FR-011 scheduled, cancelled, outdated and failed. It MUST NOT call a version outdated, refused or failed while this version is in force, also when an answer was lost. A refusal MUST name each reason with the field it is about, and MUST leave the version before in force. A withdrawal of a banner, promotion, page, achievement or item is a new version and follows the same path. While the platform does not answer, the state stays sending and the same version is sent again.

Needs: impl, test, test:content-management/fr-009-lost, test:content-management/fr-009-shown

#### FR-010: Order of versions

`req:content-management/fr-010#1`

For each document the platform MUST only accept a version that is higher than the one in force. An equal version with the same content MUST get the first answer again and change nothing. A lower version, and an equal one with other content, MUST be refused with the number of the version in force.

Needs: impl, test, test:content-management/fr-010-repeated

#### FR-011: Scheduled publication and withdrawal

`req:content-management/fr-011#1`

An administrator with the permission to publish a document MUST be able to schedule the publication of a chosen version, and the withdrawal of a document that can be withdrawn, for a time in the future, and to cancel both before that time. It MUST be sent within 60 seconds after that time, or after the return of the CMS. It MUST NOT be sent, and the document MUST say why, if the administrator who scheduled it is no longer active or no longer has the permission, or if a newer version was accepted. It is repeated for at most 24 hours while the platform does not answer, and then marked as failed. If it turns out afterwards that the platform had accepted it, the document MUST say accepted.

Needs: impl, test, test:content-management/fr-011-unknown, test:content-management/fr-011-outdated, test:content-management/fr-011-late, test:content-management/fr-011-rights

#### FR-012: Everything that can be managed

`req:content-management/fr-012#1`

Administrators MUST be able to edit and publish each of these without a release: banners, promotions, pages, games with their category and order, tournaments, seasons, level tracks, achievements, quest templates, calendars, cosmetic items of the shop, and global settings. A document can be duplicated into a new draft. A definition that is in force and missing in the CMS, such as one that the platform ships with, can be taken over as a draft, and its picture stays as it is until another one is chosen. The global settings are the contact address, the default picture for shared links, and a notice of at most 200 characters that is shown on every page. Each of the three can be empty.

Needs: impl, test, test:content-management/fr-012-shipped

#### FR-013: No amounts of the economy

`req:content-management/fr-013#1`

No document MUST have a field for an amount, a price, a factor or a limit of the economy. Where a feature offers a choice, such as the rarity of an item or the entry fee of a tournament, only the values of its closed list can be chosen. A document with an unknown field or another value MUST be refused by the platform.

Needs: impl, test

#### FR-014: Proof of the administrator

`req:content-management/fr-014#1`

The platform MUST carry out a request of the CMS only with a proof that names the administrator, their permissions and the action, that nobody else can create, and that is valid for at most 60 seconds. It MUST check the permission for the action itself, and MUST refuse a request without a valid proof before it reads or changes anything. These requests MUST NOT be reachable for browsers from the internet.

Needs: impl, test, test:content-management/fr-014-changed

#### FR-015: Commands with a reason and one effect

`req:content-management/fr-015#1`

An administrator MUST be able to block and unblock a player, to adjust a balance and to cancel a tournament. Before each command the CMS MUST show whom or what it affects and ask for a confirmation and a reason of 10 to 500 characters. A repetition of the same command MUST have no second effect and MUST show the first result. While the result is not known, the CMS MUST say so.

Needs: impl, test, test:content-management/fr-015-unavailable, test:content-management/fr-015-twice, test:content-management/fr-015-confirm, req:player-identity/fr-019#*, req:wallet/fr-015#*

#### FR-016: Finding a player

`req:content-management/fr-016#1`

An administrator with the permission `players.read` MUST be able to find a player by the exact nickname, the exact email address or the account identifier, and MUST see nickname, time of registration, whether the account is active or blocked with reason and end, and the current level. Both balances MUST only be shown with the permission `wallets.read`. The email address MUST only be shown, and only be searched for, with the permission `players.email`. There is no list of all players.

Needs: impl, test

#### FR-017: History of transactions and sessions

`req:content-management/fr-017#1`

An administrator MUST be able to read all ledger transactions of a player with the permission `wallets.read`, and all paid sessions with the permission `sessions.read`, newest first, 50 at a time, and to filter them by a range of days and by kind or game. An entry of a session MUST show its game, stake, continues, state, times, performance and payout or refund, and MUST lead to its transactions if the administrator may read them. The movements of one transaction MUST always be on the same page. Nothing in these views can be changed.

Needs: impl, test, test:content-management/fr-017-border, req:wallet/fr-016#*

#### FR-018: Switches

`req:content-management/fr-018#1`

An administrator with the permission `switches.change` MUST be able to switch each of these parts off and on, with a reason: registration, new paid sessions, tournament entries, purchases in the shop, and the exchange. Within 5 seconds the platform MUST refuse new actions of a part that is off, without any charge. What began before MUST end as usual. All parts are on at the start, and the state survives a restart.

Needs: impl, test, test:content-management/fr-018-running

#### FR-019: Pictures

`req:content-management/fr-019#1`

An administrator with the permission `content.edit` MUST be able to upload JPEG, PNG, WebP and AVIF pictures of at most 5 MB and 4096 pixels on each side. The content of the file decides about its type, not its name. A picture needs a text alternative or the mark that it is decorative before a document that uses it can be published. A picture that a version in force uses MUST NOT be deleted, and neither MUST the picture that a withdrawn item or achievement had last, because players still see it.

Needs: impl, test, test:content-management/fr-019-withdrawn, test:content-management/fr-019-content, test:content-management/fr-019-used

#### FR-020: Audit

`req:content-management/fr-020#1`

Each sign-in, change of an administrator or a role, saved version, upload, publication, schedule, switch and command, and each refused publication, switch or command, MUST leave an entry with administrator, time, action, target, reason if there is one, and result. So MUST each search for a player and each opened history of a player. An administrator with the permission `audit.read` can filter the entries by administrator, action, target and range of days. An entry MUST NOT contain a password, a link, a proof or an email address of a player, MUST NOT be changed except as FR-021 says, and is removed only after 730 days. The entry of a command MUST be saved together with its effect.

Needs: impl, test, test:content-management/fr-020-outdated, test:content-management/fr-020-together

#### FR-021: Audit after the deletion of a player

`req:content-management/fr-021#1`

The deletion of the account of a player MUST erase the reason, and any nickname or address, in every audit entry of the platform about this account, together with the deletion or not at all. Action, amount, time, result, the administrator and the account identifier MUST stay. The audit MUST show that the reason was erased. An entry in the CMS about a player MUST NOT contain a reason, a nickname or an address from the start.

Needs: impl, test, test:content-management/fr-021-failed, req:player-identity/fr-018#*

#### FR-022: Smaller version of a picture

`req:content-management/fr-022#1`

The upload of a picture that is at least 640 pixels wide MUST also store a version of it that is 640 pixels wide, with the same proportions. A document that uses the picture MUST name this version too, unless it is not lighter than the picture. Both MUST be deleted together. A picture that was uploaded before, or that a document was taken over with, has no such version and MUST stay usable. A picture that cannot be read behind its header MUST be refused, and nothing may be stored.

Needs: impl, test, test:content-management/fr-022-narrow, test:content-management/fr-022-damaged

#### FR-023: Smaller pictures on small screens

`req:content-management/fr-023#1`

In windows narrower than 640 pixels, the web application MUST load the smaller version, and not the picture itself, for covers and pictures of games, promo tiles, tournaments and editorial pages. In wider windows, and without a smaller version, it MUST load the picture itself. Banners have a picture of their own for phones.

Needs: impl, test, test:content-management/fr-023-without, req:content-management/fr-022#*

### Permissions and Start Roles

Reading documents and drafts needs no permission of its own. An owner can change every role except Owner.

| Permission | Allows | Owner | Editor | Game operator | Support | Auditor |
|---|---|---|---|---|---|---|
| `content.edit` | Drafts of banners, promotions, pages and global settings, uploads | yes | yes | yes | | |
| `content.publish` | Publishing, scheduling and withdrawing these | yes | yes | | | |
| `catalog.edit` | Drafts of games | yes | yes | yes | | |
| `catalog.publish` | Publishing and scheduling games | yes | | yes | | |
| `rewards.edit` | Drafts of achievements, quest templates, calendars, items, level tracks and seasons | yes | yes | yes | | |
| `rewards.publish` | Publishing and scheduling these | yes | | yes | | |
| `tournaments.edit` | Drafts of tournaments | yes | yes | yes | | |
| `tournaments.publish` | Publishing and scheduling tournaments | yes | | yes | | |
| `tournaments.cancel` | Cancelling a tournament | yes | | yes | | |
| `switches.change` | Switching parts off and on | yes | | yes | | |
| `players.read` | Finding a player | yes | | yes | yes | yes |
| `players.email` | Seeing and searching the email address | yes | | | yes | |
| `players.block` | Blocking and unblocking a player | yes | | | yes | |
| `wallets.read` | Balances and transactions of a player | yes | | yes | yes | yes |
| `wallets.adjust` | Adjusting a balance | yes | | | | |
| `sessions.read` | Paid sessions of a player | yes | | yes | yes | yes |
| `audit.read` | Reading the audit | yes | | | | yes |
| `administrators.manage` | Inviting and deactivating administrators, giving roles | yes | | | | |
| `roles.manage` | Creating, changing and deleting roles | yes | | | | |

### Key Entities

- **Administrator**: a person with name, email address, roles, and the state invited, active or deactivated.
- **Role**: a name and a set of permissions from the closed list.
- **Document**: one piece of content or one definition with a kind, an identifier and numbered versions.
- **Publication**: the attempt to bring one version of a document into force, with its state, its reasons and its administrator.
- **Schedule**: a publication or withdrawal with a time in the future.
- **Command**: one action on a player or a tournament, with a reason and a result.
- **Switch**: the state on or off of one part of the arcade.
- **Picture**: an uploaded file with its size and its text alternative.
- **Audit entry**: who did what to which target, when, why, and with which result.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Fast result of a publication

`req:content-management/sc-001#1`

While the platform is available, 95 of 100 publications show their result within 5 seconds after the click.

Needs: test

#### SC-002: Players do not notice a failure of the CMS

`req:content-management/sc-002#1`

While the CMS is stopped, a guest can open the lobby, a page and a game, and a player can finish a paid session and buy an item, all with the content that was published last.

Needs: test

#### SC-003: No action beyond the rights

`req:content-management/sc-003#1`

For each of the five start roles and each of the 19 permissions, a direct request for an action succeeds exactly when the table says yes.

Needs: test

### Outcomes Checked by Hand

- **First banner**: a person who has never used the CMS publishes a banner with a picture within 10 minutes, with the documentation only.
- **Keyboard**: the own views for players, histories, commands and switches can be used without a mouse.

## Assumptions

- The owner chose Payload CMS 4. On 2026-12-27 only a beta of it exists. Production waits for a stable version 4, or for the explicit
  acceptance of the beta by the owner. The plan has a trial with criteria before anything else.
- A small team of up to 20 administrators uses the CMS. It is in English and made for a desktop, but it does not have to look like the arcade.
- There is no second factor for administrators. The CMS is reachable from the internet, so a stolen password gives access until somebody
  deactivates the account. The limits of the sign-in, the short sign-in session and the audit reduce the damage.
- Every feature with a definition checks its own document when it is published, and gives the reasons for a refusal.
- 003 player-identity, 008 wallet and 021 tournaments carry out the commands, and own their limits and effects. 007 game-sessions answers with
  the sessions.
- 024 lobby-content gives the global settings to the web application, and 025 app-shell shows them.
- 003, 007, 010, 015 and 021 ask the platform for the state of their switch before they start something new.
- The interface shows times in UTC, because days, seasons and tournaments follow UTC.
- Documents and accounts of administrators are part of the daily backup of the database. The copy of published content in the platform is
  enough for players until the CMS is restored.

# Feature Specification: Lobby, Banners, Targeting, Editorial Pages and Search Engines

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: In implementation. Review by a person is open

**Not implemented yet**: FR-001, FR-002, FR-006, FR-009, FR-010, FR-021, SC-001, SC-003

**Input**: The brief of the owner: the start page is a lobby with banners and the catalog of games. Its structure is fixed and its content is
edited, with different content for guests and players, for phones and desktops, by level and time, together with editorial pages and
visibility in search engines.

## Goal and Scope

A visitor opens Knit Arcade and sees at once what is on and what they can play. An editor changes what is announced without a release, and
nobody ever sees a page that was made for somebody else.

**In scope**: the lobby and its sections, banners and promo tiles with their targeting, editorial pages, previews of drafts, what may be
stored by caches, information for every page, behaviour while a part of the platform is down, and everything that search engines and shared links read.

**Out of scope**, with the feature that owns it:

| Subject | Owner |
|---|---|
| Editing, roles, scheduled publication, upload of media, transfer and order of publications, content of the notice | content-management |
| Games, their order, their categories and the page of a game with its structured data | game-catalog |
| Tournaments, daily quests, calendar, balance, level, season | tournaments, daily-quests, daily-rewards, wallet, progression, seasons |
| Navigation, theme, languages, mascot, movement, general look of loading, empty and error states | app-shell |
| Budgets for loading speed and scores of page checks, measurement at real visits | platform-quality |

A page builder, comments, a blog, a search inside of the platform, experiments with variants and advertisements of others are not part of the
product.

## Actors

- **Guest**: a visitor without a signed-in account.
- **Player**: a person with an account, who has a level in the current season.
- **Administrator**: a person who edits and publishes content in the CMS and looks at drafts.
- **Search engine or link preview**: a program that reads public pages.

## Clarifications

### Session 2026-12-27

- Q: In which order are the sections of the lobby? → A: Banners, tournaments, catalog, promo tiles, daily block. The daily block is only for
  players (decided by the design, delegated by the owner)
- Q: How does content differ between phones and desktops? → A: Each banner and promo tile has one picture for each of the two. The choice of
  banners is the same, so the same page fits every screen (decided by the design, delegated by the owner)
- Q: Which banner wins if several apply? → A: Higher priority, then the narrower range of levels, then the later start, then the smaller
  identifier. At most five are shown (decided by the design, delegated by the owner)
- Q: When does a new level change the lobby? → A: When the page is loaded the next time (decided by the design, delegated by the owner)
- Q: Do the banners move on by themselves? → A: No. The visitor moves them, so nothing changes while somebody reads
  (decided by the design, delegated by the owner)
- Q: Where may a banner lead? → A: Only to places inside of the platform. Editorial pages may also link to other sites over an encrypted
  connection (decided by the design, delegated by the owner)
- Q: What does a visitor see while the backend is down? → A: The last public content for at most one hour, then a built-in banner. The
  games follow the feature game-catalog (decided by the design, delegated by the owner)
- Q: How does an administrator look at a draft? → A: The CMS hands over one version, and the platform answers with a link for 10 minutes. The link is
  random, so nobody can guess or change it (decided by the design, delegated by the owner)
- Q: Where do pages get the notice and the contact address from? → A: From one public answer of this feature, because it already serves everything that is the same for all visitors
  (decided by the design, delegated by the owner)
- Q: Which pages may appear in search engines? → A: Only those in a fixed table. Every other address is excluded by default
  (decided by the design, delegated by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Arrive in the lobby (Priority: P1)

A visitor opens the start page, sees what is announced and all games, and starts one of them.

**Why this priority**: It is the entrance to everything else. Banners and catalog alone are already useful.

**Independent Test**: Open the start page as a guest and as a player on a phone and a desktop, compare the sections, and reach a game with the
keyboard only.

**Acceptance Scenarios**:

1. **Given** three banners for guests and two published games, **When** a guest opens the lobby, **Then** they see the three banners, the
   tournaments, both games and the promo tiles in this order, and no daily block.
2. **Given** a signed-in player, **When** they open the lobby, **Then** they also see the daily block with their own quests.
3. **Given** no published banner, **When** a visitor opens the lobby, **Then** the built-in banner leads them to the games.
4. **Given** several banners, **When** a visitor uses only the keyboard, **Then** they can move to each banner and follow its link.
5. **Given** a loaded lobby without scripts, **When** the visitor reads it, **Then** the first banner and the games are there with working links.

---

### User Story 2 - Announce something to the right people (Priority: P1)

An administrator publishes a banner for certain visitors and a certain time, and it appears and disappears without a release.

**Why this priority**: The owner asked for content that changes without developers. It is the reason for the separation of structure and content.

**Independent Test**: Publish banners with different audiences, levels and times, set the clock, and compare what a guest and players of three
levels see.

**Acceptance Scenarios**:

1. **Given** a banner for players of level 10 to 20, **When** players of level 9, 10, 20 and 21 open the lobby, **Then** only those of level
   10 and 20 see it.
2. **Given** a banner from 12:00 to 14:00, **When** a player opens the lobby at 11:59:59, 12:00:00 and 14:00:00, **Then** they see it only at 12:00:00.
3. **Given** six banners that apply, **When** a visitor opens the lobby, **Then** the five that come first in the fixed order are shown.
4. **Given** a published banner, **When** the administrator withdraws it, **Then** a player no longer sees it at the next load, and a guest at the
   latest after 90 seconds.
5. **Given** a banner whose end is before its start, **When** it is published, **Then** it is refused with the reason and nothing changes in the lobby.

---

### User Story 3 - Never see the page of somebody else (Priority: P1)

A player shares a device or a network with others, and everybody gets their own lobby.

**Why this priority**: A balance or a level that a stranger sees is a leak, whatever else works.

**Independent Test**: Request the lobby alternately as a guest and as two players through the same store of a browser and a shared one.

**Acceptance Scenarios**:

1. **Given** a guest who loaded the lobby, **When** they sign in and open it again within a minute, **Then** they get the lobby of a player.
2. **Given** a player who signs out, **When** the next person opens the lobby in the same browser, **Then** they get the lobby of a guest.
3. **Given** two players behind one shared store, **When** they open the lobby one after the other, **Then** each gets only their own data.

---

### User Story 4 - Read about the platform and its rules (Priority: P2)

A visitor reads what Knit Arcade is, how tournaments work and what happens to their data.

**Why this priority**: Rules, terms and privacy have to be public before people register. The lobby works without them.

**Independent Test**: Publish the page about privacy, open it from the footer as a guest, change it, and withdraw it.

**Acceptance Scenarios**:

1. **Given** a published page, **When** a guest follows its link in the footer, **Then** they read its current version.
2. **Given** a page that was never published, **When** somebody opens its address, **Then** they get the page for a missing address, and no link leads there.
3. **Given** a page with a script inside of its text, **When** it is published, **Then** it is refused.

---

### User Story 5 - Be found (Priority: P2)

A person finds a public page through a search engine or a shared link, and lands on the right page.

**Why this priority**: It brings visitors, but only once there is something to visit.

**Independent Test**: Read every type of page without scripts and compare its data for search engines with the table of this specification.

**Acceptance Scenarios**:

1. **Given** the lobby, **When** a search engine reads it, **Then** it finds a title, a description, one canonical address and the content of
   the page.
2. **Given** the public profile of a player, **When** a search engine reads it, **Then** it is told not to list it.
3. **Given** a game that was hidden, **When** the site map is read later, **Then** the game is not in it.

---

### User Story 6 - Check a draft before it is public (Priority: P2)

An administrator looks at a draft in the real lobby or page before publishing it.

**Why this priority**: It prevents mistakes, but publishing works without it.

**Independent Test**: Create a preview of a draft, open it, wait until it expires, and look for the draft on all public pages.

**Acceptance Scenarios**:

1. **Given** a draft of a banner, **When** the administrator opens its preview, **Then** the lobby shows the banner and says clearly that this is a preview.
2. **Given** a preview link that is 11 minutes old, **When** somebody opens it, **Then** they get the page for a missing address.
3. **Given** a draft, **When** a guest opens the lobby, the page or the site map, **Then** nothing of the draft is there.

---

### User Story 7 - Use the lobby while something is broken (Priority: P1)

A visitor opens the lobby while a part of the platform is down, and can still use the rest.

**Why this priority**: The start page is the page that most people see during a failure.

**Independent Test**: Stop one part after the other and open the lobby each time.

**Acceptance Scenarios**:

1. **Given** the CMS is down, **When** a visitor opens the lobby or a page, **Then** nothing differs from before.
2. **Given** the tournaments cannot be loaded, **When** a visitor opens the lobby, **Then** only this section says so and offers to try again.
3. **Given** the backend has been down for 10 minutes, **When** a guest opens the lobby, **Then** they see the last public content and a note about it.
4. **Given** the backend is down and nothing was kept, **When** a visitor opens the lobby, **Then** they see the built-in banner and a message.

### Edge Cases

- A player reaches a new level while the lobby is open: nothing moves, and the next load uses the new level (FR-002).
- A new season starts and the level is 1 again: banners for level 1 apply again at the next load (FR-002).
- Two banners have the same priority and start, one is for levels 1 to 60 and one for 10 to 20: the second one comes first (FR-003).
- Only banners apply whose target is gone: the built-in banner is shown (FR-004, FR-006).
- A banner ends while somebody looks at it: it stays until the next load, and its link still works (FR-002).
- A picture cannot be loaded: the text and the button stay readable at the same place (FR-005).
- A banner leads to a game that was hidden later: the banner disappears without a change in the CMS (FR-006).
- There is one banner: no controls for moving are shown (FR-007).
- No promo tile applies: the section is left out without a gap (FR-008).
- A tournament ended a minute ago and is still being closed: it takes no place in the lobby (FR-009).
- A visitor scrolls past a banner, once without and once with reduced motion: the picture moves a little inside of its frame, or not at all (FR-005).
- No tournament is running or scheduled: the section says so and leads to the list of tournaments (FR-009).
- The sign-in session of a player has expired: they get the lobby of a guest, and it is not stored (FR-011).
- A blocked player opens the lobby: they are a guest there, because their sign-in sessions ended (FR-011).
- A guest goes back in the browser after signing in: they get the lobby of a player (FR-011).
- A guest who chose the dark theme opens the lobby: the response that others may share does not contain this choice (FR-011).
- A banner starts while the guest page is stored: guests see it at the latest 90 seconds after its start (FR-012).
- A section answers very slowly: the page does not wait longer than 2 seconds for it (FR-013).
- The backend is down for more than an hour: old announcements disappear, the built-in banner is shown, and the games stay as the catalog allows (FR-014).
- The web application starts while the backend is down: nothing was kept, so the built-in banner and a message are shown (FR-014).
- A page is withdrawn while it is linked in a banner: both the page and the banner are gone (FR-006, FR-015).
- Two pages are published for the same address: the second one is refused (FR-015).
- An older version of a page arrives after a newer one: the feature content-management decides, and the newer one stays (FR-015).
- A link inside of a page starts with something else than a place in the platform or an encrypted address: the page is refused (FR-016).
- An address has additional parameters, for example from a shared link: the canonical address has none (FR-018).
- The site map is read while the backend is down: it is never empty by mistake (FR-019).
- The notice cannot be read: pages appear without it (FR-021).
- A preview link is passed on: it works for anybody until it expires, shows nothing else than the one draft, and is never listed (FR-020).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Structure of the lobby

`req:lobby-content/fr-001#1`

The start page MUST show its sections in this order: banners, active tournaments, all published games in the order of the catalog, promo
tiles, and for players the daily block. The first banner and the games MUST be readable, with working links, before any script runs. Content
from the CMS MUST NOT be able to add, remove or reorder a type of section.

Needs: impl, test, req:game-catalog/fr-009#*

#### FR-002: Selection of banners and promo tiles

`req:lobby-content/fr-002#1`

A banner or promo tile MUST be shown only if all of its conditions are true when the page is requested: its audience, which is guests,
players or everybody; its range of levels, which includes both ends, lies between 1 and 60 and is compared with the level in the current
season; and its time, which includes the start and excludes the end. A missing range, start or end is no condition. Only the audience of
players can have a range of levels. If the level cannot be read, no range is met. A page that is already open MUST NOT change its selection.

Needs: impl, test, test:lobby-content/fr-002-level, req:progression/fr-008#*

#### FR-003: Order and number of banners

`req:lobby-content/fr-003#1`

Banners that apply MUST be ordered by the higher priority, from 0 to 100, then by the range with fewer levels, where no range counts as 60, then
by the later start, where no start is the earliest, then by the smaller identifier. The first five MUST be shown. The same content, visitor and
instant MUST always give the same result.

Needs: impl, test, test:lobby-content/fr-003-range

#### FR-004: Built-in banner

`req:lobby-content/fr-004#1`

If no banner can be shown, the lobby MUST show one banner that is part of the platform, needs neither CMS nor backend, and leads to the games. It
MUST NOT be shown together with others.

Needs: impl, test, test:lobby-content/fr-004-target

#### FR-005: Content of a banner

`req:lobby-content/fr-005#1`

A banner MUST have a title of at most 60 characters, a text of at most 140, a label of its button of at most 24, one alternative text of at most 125
characters or the mark that the pictures are decorative, a picture for phones in the ratio 4:3 with a width of at least 800 pixels, and one for desktops in the ratio 3:1 with
a width of at least 1920 pixels, each of at most 300 KB. Every text MUST exist in English and may exist in other languages of the platform. A publication that breaks a
limit, has a start that is not before its end, or a range that FR-002 does not allow MUST be refused with every reason, and the version in force MUST stay. The lobby
MUST load only the picture that fits the layout in use, reserve its place, and keep the
text readable if it does not arrive. The picture MUST have the parallax effect of the feature app-shell inside of its fixed frame, while title, text and button stand still, and MUST stand still with
reduced motion.

Needs: impl, test, test:lobby-content/fr-005-picture, test:lobby-content/fr-005-motion, req:app-shell/fr-016#*, req:app-shell/fr-017#*, req:content-management/fr-009#*, req:content-management/fr-019#*

#### FR-006: Targets of banners and promo tiles

`req:lobby-content/fr-006#1`

A banner or promo tile MUST lead to exactly one place inside of the platform: a game, a tournament, an editorial page, or one of the pages for the
catalog, the list of tournaments, rewards, shop, ranking, own profile and registration. Any other target MUST be refused at the publication. If the game is not
published, the tournament neither scheduled nor running, or the page not published when the lobby is requested, the banner or tile MUST be left out, and the next one
MUST take its place.

Needs: impl, test, test:lobby-content/fr-006-replacement

#### FR-007: Moving between banners

`req:lobby-content/fr-007#1`

With two or more banners, a visitor MUST be able to move to the next, the previous and any single banner with touch, mouse and keyboard, and
assistive technology MUST learn the position and the number of banners. Banners MUST NOT move by themselves. With one banner, no control for
moving may be shown.

Needs: impl, test

#### FR-008: Promo tiles

`req:lobby-content/fr-008#1`

The lobby MUST show at most four promo tiles, selected and ordered by the same rules as banners. A tile MUST have a title of at most 40 characters, a text of
at most 80, an alternative text as in FR-005, one picture in the ratio 3:2 with a width of at least 600 pixels and at most 100 KB, and one target. If no tile applies, the section MUST be left out.

Needs: impl, test

#### FR-009: Active tournaments

`req:lobby-content/fr-009#1`

The lobby MUST show at most four tournaments: first the running ones by the earliest end, then the scheduled ones by the earliest start. A tournament that has ended MUST NOT be among them, also while it is still being closed. Each one MUST
show its name, its games, its entry fee and when it starts or ends, and lead to its page. If there is none, the section MUST say so and link to the
list of tournaments.

Needs: impl, test, test:lobby-content/fr-009-empty, test:lobby-content/fr-009-closing, req:tournaments/fr-019#*

#### FR-010: Daily block

`req:lobby-content/fr-010#1`

For a player, the lobby MUST show today's daily quests with their progress, whether the calendar reward of today is still to be claimed, and whether the
daily refill is available, each with a link to the place where the player can act. Guests MUST NOT see this block. Showing the block MUST NOT claim anything.

Needs: impl, test, req:daily-quests/fr-017#*, req:daily-rewards/fr-010#*, req:wallet/fr-010#*

#### FR-011: Separation of visitors

`req:lobby-content/fr-011#1`

An answer with a page or with data whose request carries a sign-in session, valid or not, MUST be marked as private and as not to be stored. A page that may
be stored by others MUST be the same for every visitor and MUST NOT contain anything that depends on what the visitor sent besides the
address, including the preferences for theme, language, sound and movement. After signing in or out, a visitor MUST NOT get a stored page of the
state before, also not when they go back in the browser.

Needs: impl, test, test:lobby-content/fr-011-back, test:lobby-content/fr-011-expired, req:player-identity/fr-007#*, req:app-shell/fr-003#*

#### FR-012: Freshness

`req:lobby-content/fr-012#1`

A player MUST get the content that is in force at the moment of the request. A public page for guests may be stored for at most 60 seconds, or for a shorter time that the owner of the page demands, and the data
it is made from for at most 30 seconds, so that a publication, a withdrawal, a start and an end are visible for guests after at most 90 seconds
while the backend is available.

Needs: impl, test

#### FR-013: Sections that fail alone

`req:lobby-content/fr-013#1`

A section that fails, or does not answer within 2 seconds, MUST appear with its last public content if FR-014 allows that, and otherwise say that it is not
available and offer to try again for itself alone. All other sections MUST appear as usual, and their content and order MUST NOT change.

Needs: impl, test, test:lobby-content/fr-013-slow, req:app-shell/fr-013#*

#### FR-014: Lobby during an outage

`req:lobby-content/fr-014#1`

While the CMS is down, lobby and editorial pages MUST show the published content as before. While the backend is down, guests MUST get the last public
banners, promo tiles, tournaments and pages that are not older than 1 hour, with a remark that they may be outdated. A player MUST then get the built-in banner and a message that
their own data is not available. Without such content, everybody MUST get the built-in banner and a message with the possibility to try again. The section with the games MUST follow the
feature game-catalog, which also applies to its last copy. If neither public content nor games can be shown, the answer MUST be marked as a temporary failure for search
engines.

Needs: impl, test, test:lobby-content/fr-014-age, test:lobby-content/fr-014-start, req:game-catalog/fr-018#*, req:engineering-foundation/fr-007#*

#### FR-015: Editorial pages

`req:lobby-content/fr-015#1`

An administrator MUST be able to publish, replace and withdraw a page with a title, a description and a text under an address of its own. Title and description follow the
limits of FR-018. The part of the address that names the page has 1 to 60 lower-case letters, digits and hyphens, is unique among published pages, and MUST NOT change after the first
publication. A publication that breaks these rules MUST be refused. A page that is not published MUST be answered like a missing address. The footer MUST link to the pages about the
platform, help, tournament rules, privacy and terms, each only while it is published.

Needs: impl, test, test:lobby-content/fr-015-taken, req:content-management/fr-010#*, req:content-management/fr-011#*

#### FR-016: Safe text of pages

`req:lobby-content/fr-016#1`

The text of an editorial page MUST consist only of headings of the second and third level, paragraphs, lists, emphasis, pictures with an alternative text or the mark that they
are decorative, and links to places inside of the platform or to other sites over an encrypted connection. A text with anything else, such as a script, a form or embedded content, MUST be
refused at the publication with the place of the problem, and MUST never be executed.

Needs: impl, test, test:lobby-content/fr-016-link

#### FR-017: Pages in search engines

`req:lobby-content/fr-017#1`

Every page MUST tell search engines whether they may list it, as in this table. An address that is not in the table MUST NOT be listed.

| Page | Listed |
|---|---|
| Lobby | yes |
| Catalog of all games | yes |
| Catalog limited to a category | no |
| Page of a published game | yes |
| List of tournaments, and page of a scheduled or running tournament | yes |
| Page of a finished or cancelled tournament | no |
| Ranking of the season, and page of the running season | yes |
| Another view of a listed page that a parameter chooses, such as the ranking of a game | no |
| Published editorial page | yes |
| Public profile of a player | no |
| Page in which a game is played | no |
| Shop, progress, rewards with quests and achievements, wallet with exchange, loyalty, own game sessions and each of them, account, own profile, settings | no |
| Registration, sign-in, confirmation of an address, new password | no |
| Preview, error page, missing address | no |

Needs: impl, test

#### FR-018: Description for search engines and shared links

`req:lobby-content/fr-018#1`

Every listed page MUST contain, before any script runs, its language, a title of its own of at most 60 characters, a description of at most 160 characters, exactly
one canonical address that is absolute, encrypted and without parameters, and a title, a description and a picture for shared links. The lobby MUST describe the site and
an editorial page MUST describe itself as structured data. These data MUST agree with what a visitor sees and MUST NOT contain invented ratings.

Needs: impl, test

#### FR-019: Site map and rules for programs

`req:lobby-content/fr-019#1`

The platform MUST offer a site map with exactly the canonical addresses of all pages that may be listed, and the time of the last change where it is known. A
page that is published, hidden or withdrawn MUST be in it or gone from it after at most 90 seconds. While the backend is down, the last site map of at most
1 hour or a temporary failure MUST be answered, never an empty or partial one. The rules for programs MUST name the site map, exclude the requests
of the interface to the backend, and MUST NOT block a page whose exclusion from the list has to be read.

Needs: impl, test, test:lobby-content/fr-019-outage

#### FR-020: Drafts and previews

`req:lobby-content/fr-020#1`

A draft MUST NOT appear in the lobby, in a page, in the site map or in any other public response. An administrator MUST be able to open one version of a draft of a banner, a promo tile or a
page through a link that only the platform can create and that works for 10 minutes. The preview MUST show this version in its real place although its conditions are not met, say that it is a preview, be private, not
stored and not listed, and MUST NOT change anything that is published. A draft that could not be published MUST be refused with the same reasons. A changed or expired link MUST be answered like a missing address.

Needs: impl, test, test:lobby-content/fr-020-expired, req:content-management/fr-014#*

#### FR-021: Information for every page

`req:lobby-content/fr-021#1`

Every page MUST be able to show the notice, the contact address, the default picture for shared links and the running season, as the features content-management and seasons define them,
from one public answer that contains no data of a player. A change MUST follow the times of FR-012. If this answer is not available, a page MUST work without a notice and without these data.

Needs: impl, test, req:content-management/fr-012#*, req:seasons/fr-018#*

### Key Entities

- **Banner**: An announcement at the top of the lobby, with texts, two pictures, one target, audience, range of levels, time and priority.
- **Promo tile**: A smaller announcement below the games, with the same conditions as a banner.
- **Editorial page**: A text with a title, a description and a permanent address.
- **Published copy**: The version of a banner, promo tile or page that is in force. It does not need the CMS.
- **Target**: The place inside of the platform to which a banner or tile leads.
- **Information for every page**: Notice, contact address, picture for shared links, running season and the published pages.
- **Preview**: The temporary view of one version of a draft.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: No page of somebody else

`req:lobby-content/sc-001#1`

In 300 requests for the lobby through one shared store, alternately from a guest and two players of different levels, no response contains a level, a quest or a
banner that is meant for another one of them.

Needs: test

#### SC-002: Announced without a release

`req:lobby-content/sc-002#1`

A banner that is published while the platform runs is visible for a player at the next load and for a guest within 90 seconds, without a restart of any part.

Needs: test

#### SC-003: Usable on every screen

`req:lobby-content/sc-003#1`

At a width of 320 pixels and with the keyboard only, a visitor reaches every banner, tournament, game, promo tile and link of the footer of the lobby, without
scrolling sideways.

Needs: test

### Outcomes Checked by Hand

- **Search engines**: four weeks after the start, the report of one search engine shows the listed pages of the table and none of the others.
- **Shared links**: the address of the lobby, of a game and of an editorial page shows its picture and title in two common messengers.
- **Editors**: a person who never did it before publishes a banner for a given audience and time in less than 10 minutes.

## Assumptions

- The feature content-management gives editors the forms, keeps drafts and versions, publishes on time, and shows reasons of a refusal. It decides who may
  create a preview. This feature decides what a valid banner, promo tile and page is, and what is shown to whom.
- The features tournaments, daily-quests, daily-rewards and wallet provide the data of their sections, and game-catalog the published games in their order. Until they
  exist, their section is left out.
- The level comes from the feature progression. If it cannot be read, no banner with a range of levels applies.
- The lobby takes the place of the start page of the feature engineering-foundation. That page still shows the brand without scripts and still
  says whether the platform is ready.
- The boundary between the layouts for phones and desktops belongs to the feature app-shell. Both pictures are part of the same page.
- The texts of privacy and terms are public before the first registration in production. The owner approved the [drafts](../../docs/content/starter-pages.md) on
  2026-12-27, and decided that this demonstration project needs no further legal work. The five pages of the footer have to say at least this:

  | Page | Content |
  |---|---|
  | About | What Knit Arcade is, that beads and stitches have no money value, where to ask questions |
  | Help | Account, stakes, refill, lost connections and refunds, saved games |
  | Tournament rules | Entry, attempts, order of places, prizes, cancellation, as the feature tournaments defines them |
  | Privacy | Which data exist, why and how long, export and deletion, backups, and the anonymous measurement of loading times of the feature platform-quality |
  | Terms | Who may play, fair play, blocks, no real money |
- Texts are in English. A text without a translation is shown in English, as the feature app-shell defines it.
- The numbers here are choices of the design and were not measured: five banners, four tiles, four tournaments, 60 and 30 seconds, 2 seconds, 1 hour, 10 minutes.

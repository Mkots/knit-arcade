# Feature Specification: App Shell

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Draft. Implemented except for FR-006 and FR-021. The main test of FR-020 waits for the sign-in. Review by a person is open

**Input**: The brief of the owner: a mobile-first interface with bottom navigation on phones, a sidebar and a header on the desktop, a light
and a dark theme, a mascot, small animations and parallax, in English and prepared for more languages.

## Goal and Scope

Every page of the platform shares one frame: navigation, header, themes, states, motion and language. This feature defines the frame and the
parts that other features put into it, so that they look and behave alike.

**In scope**: colors and themes, navigation on phones and desktops, the account area of the header, keyboard use, small screens, dialogs,
notices, the states of a section, the mascot, knitted decorations, motion, the texts of the interface, formats of numbers and times, preferences of the device, colors of
the season themes, and the places of the notice and the contact address of the operator.

**Out of scope**:

| Subject | Owner |
|---|---|
| Content and structure of the lobby, editorial pages, search engines, caching of pages | lobby-content |
| Sign-in, registration, the account page | player-identity |
| Catalog, page of a game, the page on which a game runs | game-catalog, game-integration |
| Balances, and the effect of boosters | wallet, daily-rewards |
| Delivery of the preferences to a game | game-integration |
| Budgets for loading and responsiveness | platform-quality |
| Boundaries of days and seasons, names and choice of the theme of a season | seasons |
| Text of the notice and the contact address | content-management. Delivered by lobby-content |
| Footer with links to the editorial pages | lobby-content |

**Actors**: a guest, a player, and the authors of all other features, who use the shared parts.

## Clarifications

### Session 2026-12-27

- Q: Which entries does the bottom navigation have? → A: Lobby, Games, Tournaments, Rewards and Profile. All other destinations are in a menu (decided by the design, delegated by the owner).
- Q: From which width on is the sidebar used? → A: From 1024 pixels on. Everything below uses the bottom navigation (decided by the design, delegated by the owner).
- Q: What does a guest find behind Rewards and Profile? → A: The same entries. Their pages explain what an account offers and lead to the sign-in (decided by the design, delegated by the owner).
- Q: Can a player switch motion on although the device asks for less? → A: No. The setting can only reduce motion (decided by the design, delegated by the owner).
- Q: Are preferences stored with the account? → A: No. They belong to the browser, for players too (decided by the design, delegated by the owner).
- Q: What decides the language of a page? → A: Its address. English has no language in the address. The language of the browser is not used, so one address always has one content (decided by the design, delegated by the owner).
- Q: What is the mascot? → A: Purl, a cat made of a ball of yarn, with five moods (decided by the design, delegated by the owner).
- Q: Which knitted decorations exist? → A: A stitched edge, a knitted band and a yarn line. Other features use these and add none of their own (decided by the design, delegated by the owner).
- Q: Do notices disappear by themselves? → A: No. They stay until they are closed or the page changes, so that nobody has to read against time (decided by the design, delegated by the owner).
- Q: What do the season themes change? → A: Only an accent and a soft background for the page of the season and marks of the season. All other colors stay (decided by the design, delegated by the owner).
- Q: Can a visitor close the notice of the operator? → A: No. It is short and stays until the operator removes it (decided by the design, delegated by the owner).
- Q: Does the platform start without a connection? → A: No. An open page stays usable for reading, and a new page needs a connection (decided by the design, delegated by the owner).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Find the way on every device (Priority: P1)

A visitor reaches every part of the platform with a thumb, a mouse or a keyboard, and always sees where they are.

**Why this priority**: No other feature can be reached without navigation.

**Independent Test**: Visit all destinations with a phone and with a desktop, once with touch or mouse and once with the keyboard alone.

**Acceptance Scenarios**:

1. **Given** a phone, **When** a visitor opens the lobby, **Then** five entries are at the bottom and Lobby is marked as current.
2. **Given** a desktop, **When** a visitor collapses the sidebar and opens another page, **Then** the sidebar is still collapsed and each entry has a name.
3. **Given** a keyboard, **When** a visitor presses Tab once on a new page and then Enter, **Then** the focus is at the main content.
4. **Given** a screen of 320 pixels, **When** a visitor opens any page, **Then** nothing has to be scrolled sideways.

---

### User Story 2 - See the own state (Priority: P1)

A player sees their balance and active boosters on every page, and a guest sees how to sign in.

**Why this priority**: The balance decides what a player can do next.

**Independent Test**: Open a page as a guest, as a player with a booster, and as a player while the backend is down.

**Acceptance Scenarios**:

1. **Given** a player with 1250 beads, 300 stitches and a booster for XP, **When** they open a page, **Then** the header shows both balances and the booster with its remaining time.
2. **Given** a guest, **When** they open a page, **Then** the header offers to sign in and to create an account, and shows no balance.
3. **Given** the balance cannot be read, **When** a player opens a page, **Then** the header says that it is unavailable and does not show 0.

---

### User Story 3 - Read comfortably (Priority: P1)

A visitor uses the light or the dark theme, follows the device or chooses, and never sees the wrong one flash up.

**Why this priority**: Colors are the base of every component. A second theme that is added later touches all of them.

**Independent Test**: Choose each value, reload, and compare the first painted frame with the chosen theme.

**Acceptance Scenarios**:

1. **Given** no choice and a dark device, **When** a visitor opens a page, **Then** the first painted frame is dark.
2. **Given** a dark device, **When** a visitor chooses the light theme and reloads, **Then** the first painted frame is light.
3. **Given** the choice "system", **When** the device changes to dark, **Then** the open page follows without a reload.

---

### User Story 4 - Understand what happens (Priority: P2)

A visitor sees that something loads, that there is nothing yet, or that something failed, and what they can do.

**Why this priority**: A part of the platform can be down at any time, and the rest must stay useful.

**Independent Test**: Put one section into each state and check the text, the action, and that all other sections work.

**Acceptance Scenarios**:

1. **Given** a section whose request fails, **When** the page is open, **Then** this section shows a reason and a way to try again, and all others work.
2. **Given** an open page, **When** the connection is lost, **Then** a notice says so and the content stays.
3. **Given** a lost connection, **When** it returns, **Then** the notice disappears and failed sections load again.

---

### User Story 5 - Enjoy the knitted world calmly (Priority: P3)

A visitor meets Purl, knitted decorations and small movements, and can switch the movement off.

**Why this priority**: It gives the platform its character, but nothing depends on it.

**Independent Test**: Compare pages with and without reduced motion, and read them with assistive technology.

**Acceptance Scenarios**:

1. **Given** an empty list, **When** it is shown, **Then** Purl sleeps next to a text that says everything needed.
2. **Given** a device that asks for less motion, **When** a visitor scrolls the lobby, **Then** no layer moves against another one.
3. **Given** either theme, **When** a page with cards is shown, **Then** the header has its knitted band and each card its stitched edge.

---

### User Story 6 - Add a language later (Priority: P3)

A contributor adds a language by translating one list of texts, without changing a page.

**Why this priority**: Only English is offered now, but texts spread over the code would make a second language expensive.

**Independent Test**: Add an incomplete test language and open pages in it.

**Acceptance Scenarios**:

1. **Given** a language without a translation for one text, **When** a page uses it, **Then** the English text appears.
2. **Given** a contributor writes a visible text directly into a page, **When** the checks run, **Then** they fail and name the place.

---

### Edge Cases

- The browser stores nothing for this site: a preference applies to the open page only, and every page works with the defaults (FR-020).
- A stored preference has an unknown value: its default is used, and the other preferences stay (FR-020).
- A page for guests is kept in a cache and delivered to somebody with another theme: they still see their own theme from the first frame (FR-003).
- The device switches between light and dark while the visitor has chosen a theme: nothing changes (FR-002).
- A page belongs to no entry of the navigation, such as the terms: no entry is marked (FR-004, FR-005).
- The window is resized or turned across 1024 pixels: the navigation changes, and the content, its inputs and an open game stay (FR-005).
- A player has 1 234 567 beads on a phone: the header shows 1.2M, and assistive technology reads the whole number (FR-006).
- The clock of the device is wrong by an hour: the remaining time of a booster is still right (FR-006).
- A booster ends while the page is open: it disappears from the header within one minute (FR-006).
- The sign-in ends on another device while a page is open: the header changes to that of a guest with the next answer that says so (FR-006).
- A dialog is opened by an element that no longer exists when it closes: the focus goes to the main content (FR-010).
- Five notices arrive at once: three are visible, and the others follow when one is closed (FR-011).
- A section answers after 150 milliseconds: no loading state flashes up (FR-012).
- A section never answers: after 10 seconds it shows an error with a way to try again (FR-012).
- The backend answers with a code that the interface does not know: a general text appears, with the number of the request (FR-013).
- The connection is lost while an action is on its way: the shell does not repeat it, also not after the connection returned. The feature of the action decides (FR-014).
- The picture of the mascot cannot be loaded: the text is complete, and no broken picture is visible (FR-015).
- The device forces its own colors, for example for more contrast: the decorations are gone, and texts, borders of controls and the focus stay visible (FR-022).
- The visitor switches reduced motion on during an animation: it jumps to its end (FR-017).
- The notice of the operator cannot be read: the page appears without it and without an error (FR-021).
- The operator switched a part off, such as the shop: its section says that it is closed for now, and not that a service is down (FR-013).
- Only the filter in the address of a page changes: the focus and the position stay (FR-008).
- An address names a language that is not offered: the page is not found, and nothing is redirected (FR-019).
- A visitor enlarges the text to 200 percent at a width of 640 pixels: all content and functions stay available (FR-009).
- The time zone of a visitor is not known while a page is prepared: the time is shown in UTC with the word UTC until the local time is known (FR-018).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Readable colors

`req:app-shell/fr-001#1`

The light and the dark theme MUST define the same named colors. Every pair of text and background that the shared parts use MUST have a contrast of at least 4.5:1, and every border or symbol that is needed to recognize a control at least 3:1, in both themes. For each of the season themes classic, spring, summer, autumn and winter, both themes MUST define an accent and a soft background that keep the same contrasts.

Needs: impl, test

#### FR-002: Choice of the theme

`req:app-shell/fr-002#1`

A visitor MUST be able to choose between system, light and dark. The default is system, which follows the device, also when the device changes while a page is open. A choice MUST take effect at once without a reload.

Needs: impl, test

#### FR-003: Right theme from the first frame

`req:app-shell/fr-003#1`

The first painted frame of every page MUST already have the theme that applies to the visitor. This MUST also hold for a page that was prepared for, or kept from, another visitor.

Needs: impl, test, test:app-shell/fr-003-shared

#### FR-004: Navigation on small screens

`req:app-shell/fr-004#1`

Below a width of 1024 pixels, a bar at the bottom MUST have the five entries Lobby, Games, Tournaments, Rewards and Profile, each with a symbol and a visible name. A menu in the header MUST lead to Rankings, Shop, Wallet and Settings. The entry of the current page MUST be marked by more than its color. The bar MUST be hidden while a game is open on its page, which MUST keep a visible way back.

Needs: impl, test

#### FR-005: Navigation on large screens

`req:app-shell/fr-005#1`

From a width of 1024 pixels on, a sidebar at the left MUST offer all destinations of the small screens and mark the current one in the same way. A visitor MUST be able to collapse it to symbols, which keep their names for assistive technology and show them on focus and hover. Crossing the width MUST NOT reload the content of the page.

Needs: impl, test, test:app-shell/fr-005-resize

#### FR-006: Account area

`req:app-shell/fr-006#1`

The header of every page MUST show a player their beads, their stitches, each active booster with its remaining time in hours and minutes, and an account menu that leads to Progress and Account. It MUST show a guest a way to sign in and to create an account. A value that cannot be read MUST be shown as unavailable and never as 0. Below 1024 pixels, balances from 100 000 on MUST be shortened and rounded down, with the whole number available to assistive technology. The remaining time MUST NOT depend on the clock of the device being right.

Needs: impl, test, test:app-shell/fr-006-guest, test:app-shell/fr-006-unavailable, test:app-shell/fr-006-short, test:app-shell/fr-006-clock, test:app-shell/fr-006-ended, req:wallet/fr-001#*, req:daily-rewards/fr-016#*

#### FR-007: Use with a keyboard

`req:app-shell/fr-007#1`

Every function of the shell MUST work with the keyboard alone, in the visual order, with a visible focus and without a trap. The first element of each page that takes the focus MUST be a link that jumps to the main content.

Needs: impl, test

#### FR-008: Change of the page

`req:app-shell/fr-008#1`

After a change to another page without a reload, the focus MUST be at the heading of the new page, its title MUST be announced to assistive technology, and the view MUST start at the top. Going back MUST restore the earlier position.

Needs: impl, test, test:app-shell/fr-008-filter

#### FR-009: Small screens and touch

`req:app-shell/fr-009#1`

Every page MUST show all content and functions without scrolling sideways at a width of 320 pixels, and at a width of 640 pixels with text enlarged to 200 percent. Every control MUST have a target of at least 44 by 44 pixels, except links inside of running text.

Needs: impl, test

#### FR-010: Dialogs

`req:app-shell/fr-010#1`

A dialog MUST have a name, keep the focus inside while it is open, and close with Escape or a visible button without carrying out its action. Afterwards the focus MUST return to the element that opened it, or to the main content if that is gone.

Needs: impl, test, test:app-shell/fr-010-gone

#### FR-011: Notices

`req:app-shell/fr-011#1`

A notice MUST be announced to assistive technology without moving the focus, and MUST stay until the visitor closes it or changes the page. At most 3 notices may be visible at once, and further ones MUST wait in their order.

Needs: impl, test, test:app-shell/fr-011-waiting

#### FR-012: Loading and empty sections

`req:app-shell/fr-012#1`

A section that waits longer than 200 milliseconds MUST show a placeholder of about its later size and be marked as busy. After 10 seconds without an answer, it MUST show an error. A section without content MUST say so and name a next step if there is one.

Needs: impl, test, test:app-shell/fr-012-fast, test:app-shell/fr-012-limit, test:app-shell/fr-012-empty

#### FR-013: Failed sections

`req:app-shell/fr-013#1`

A section that fails MUST show what happened in the words of the arcade and a button to try again, while the navigation and all other sections keep working. It MUST tell apart a service that is unavailable, a part that the operator closed, and any other failure. For an unknown failure it MUST show a general text and the number of the request, and never a technical message.

Needs: impl, test, test:app-shell/fr-013-unavailable, test:app-shell/fr-013-closed, test:app-shell/fr-013-unknown

#### FR-014: Lost connection

`req:app-shell/fr-014#1`

When the browser loses its connection, the shell MUST say so on the open page, keep the visible content, and disable the shared buttons for actions that need the backend. When the connection returns, it MUST remove the message and load the failed sections again. It MUST NOT repeat an action by itself.

Needs: impl, test, test:app-shell/fr-014-action

#### FR-015: Mascot

`req:app-shell/fr-015#1`

The mascot Purl MUST exist in the five moods happy, sad, thinking, sleeping and cheering. The shared states MUST use thinking for loading, sleeping for empty, and sad for a failure and a lost connection. The mascot MUST be hidden from assistive technology, and the text next to it MUST contain all information without it.

Needs: impl, test, test:app-shell/fr-015-missing

#### FR-016: Small movements

`req:app-shell/fr-016#1`

An animation of the interface MUST last from 150 to 300 milliseconds, MUST NOT change the layout of other elements, and MUST NOT delay an input. Only a loading placeholder may repeat its animation. Layers of a parallax effect MUST NOT contain text or controls, may be a picture with an alternative text, and MUST NOT move more than 12 pixels from their place.

Needs: impl, test

#### FR-017: Reduced motion

`req:app-shell/fr-017#1`

If the device or the setting of the visitor asks for less motion, every parallax effect, movement and repeated animation MUST be off, and changes MUST appear at once. The setting has the values system and reduced, and system is the default. A change MUST take effect without a reload.

Needs: impl, test

#### FR-018: Numbers and times

`req:app-shell/fr-018#1`

Numbers, dates and times MUST be shown in the format of the language of the page. An instant MUST be shown in the time zone of the visitor, and in UTC with the word UTC until that zone is known. The end of a day, week, season or tournament MUST show both the local time and UTC. A season MUST be named by its month in UTC.

Needs: impl, test

#### FR-019: Texts and languages

`req:app-shell/fr-019#1`

Every visible or announced text of the interface MUST come from a catalog of texts by language, including plural forms. English is the default and MUST be complete. A text that is missing in another language MUST appear in English. The address MUST decide the language of a page, without a language for English, and the page MUST name its language for assistive technology. The control for the language MUST only be shown if more than one is offered.

Needs: impl, test, test:app-shell/fr-019-fallback, test:app-shell/fr-019-unknown, test:app-shell/fr-019-literal

#### FR-020: Preferences of the device

`req:app-shell/fr-020#1`

Theme, sound, reduced motion, language and the state of the sidebar MUST be kept in the browser for 365 days after the last visit, unless the browser forgets them earlier, for guests and players alike. They MUST survive signing in and out. The settings page MUST offer the first four, except the language while only one is offered. Sound is on by default. If the stored language differs from the one of the page, the shell MUST offer a link to the page in the stored one. A missing or invalid value MUST count as its default. The preferences MUST NOT contain or identify an account.

Needs: impl, test, test:app-shell/fr-020-invalid, test:app-shell/fr-020-refused

#### FR-021: Notice and contact of the operator

`req:app-shell/fr-021#1`

While the operator has published a notice, every page MUST show it as plain text above its content. The contact address of the operator MUST be shown on the settings page and next to an unknown failure. If the notice or the address cannot be read, the page MUST work without it.

Needs: impl, test, test:app-shell/fr-021-missing, req:content-management/fr-012#*

#### FR-022: Knitted decorations

`req:app-shell/fr-022#1`

The shared parts MUST have a closed set of three knitted decorations: a stitched edge inside of cards and dialogs, a knitted band under the header, and a yarn line as a divider. They MUST be hidden from assistive technology, MUST NOT carry information, take input or lie behind text, and MUST look the same in both themes apart from the colors. If the device forces its own colors, they MUST disappear without a loss of content or function.

Needs: impl, test, test:app-shell/fr-022-forced

### Key Entities

- **Destination**: A part of the platform with a name, a symbol and a place in the navigation.
- **Theme**: A complete set of named colors. The choice is system, light or dark, and the result is always light or dark.
- **Section**: A part of a page with a state of its own: loading, empty, ready, failed, or unavailable.
- **Notice**: A short message about something that happened, which the visitor closes.
- **Catalog of texts**: All texts of the interface in one language, each under a stable name.
- **Preferences**: The choices of one browser: theme, sound, reduced motion, language and sidebar.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Accessible in both themes

`req:app-shell/sc-001#1`

The lobby, the settings page and a page with every shared part have no violation of WCAG 2.2 at the levels A and AA that an automated check
finds, in the light and the dark theme, on a phone and on a desktop.

Needs: test

#### SC-002: Short ways

`req:app-shell/sc-002#1`

From every page with navigation, each destination is reached with at most 2 activations by touch or mouse, on a phone and on a desktop.

Needs: test

#### SC-003: A new language without changes of pages

`req:app-shell/sc-003#1`

With a test language that marks every text, the shell, the settings page and a page with every shared part show no unmarked text of the
interface.

Needs: test

### Outcomes Checked by Hand

- **Screen reader**: a person signs in, opens a game page and reads the balance with VoiceOver on a phone and on a desktop, without help.
- **Character**: Purl and all symbols are original, and their moods are recognized by at least 4 of 5 people who see them without text.

## Assumptions

- The current versions of the common browsers are supported. Changing a preference needs scripts, reading a page does not.
- Balances and boosters, with the time of the backend, come from wallet and daily-rewards. A feature that changes a balance tells the shell
  to read it again.
- Each feature owns the content of its page and its own texts in the catalog. Editorial content and names of games come from lobby-content
  and game-catalog, with the same fallback to English.
- The play page belongs to game-integration, and the shell only hides its bar there.
- A browser can delete stored data earlier than asked. Some do so after a few days without a visit.
- The platform itself plays no sounds. The setting is for the games.
- The pictures of Purl and the symbols do not exist yet. They have to be drawn as original work before the implementation is complete.
- Another open page of the same browser takes over a changed preference when it is loaded again.
- Installing the platform as an app, notifications outside of the page and languages written from right to left are out of scope.

# Tasks: App Shell

**Input**: Design documents from `/specs/025-app-shell/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, quickstart.md

**Tests**: Every requirement with `test` in its needs has a test task. A test is written first and has to fail for the right reason.

**Organization**: By user story, so that each one can be built and shown alone.

- **[P]**: can run next to its neighbours, because it changes other files.
- **(tag)**: the task that carries the tag of the requirement, once in the code and once in the tests.

## Prerequisites

| From | What is needed | Kind | Earlier start with |
|---|---|---|---|
| Owner | Acceptance of ADR-0037 | Decision | Nothing. User story 6 and all texts wait for it |
| Owner | Original pictures of Purl and the symbols | Assets | Simple shapes drawn for the tests. The feature is not complete with them |
| 003 player-identity | Whether a request belongs to a player, sign-in in the browser tests | Runtime, user story 2 | The header of a guest |
| 008 wallet | `GET /v1/wallet` | Runtime, user story 2 | The unavailable state |
| 014 daily-rewards | `GET /v1/boosters` with the end and the time of the backend | Runtime, user story 2 | No boosters |
| 024 lobby-content with 023 content-management | `GET /v1/site` with notice and contact address | Runtime, FR-021 | A page without both |

User stories 1, 3, 4, 5 and 6 can start without another feature. Two requirements in them are only complete later: FR-020 needs sign-in and sign-out of 003 for its
test, and FR-021 needs 023 and 024. The amendment 2.0.0 of the constitution is not needed.

## Phase 1: Setup

**Purpose**: Places for tests, settings and shared parts.

- [x] T001 Add Vitest with the source `ui` to packages/ui/vitest.config.ts, packages/ui/package.json and specknit.toml, like the other packages
- [x] T002 Add the setting `WEB_TEST_PAGES`, refused together with the environment `production`, with its unit test, to apps/web/src/config.server.ts, apps/web/src/config.server.test.ts, .env.example and turbo.json, and set it for the browser tests in tests/e2e/playwright.config.ts

## Phase 2: Foundational

**Purpose**: What every story uses.

- [x] T003 [P] Test "The stored preferences have the theme purple and sound off" as `test:app-shell/fr-020-invalid` in apps/web/src/features/preferences/preferences.test.ts. Cover each field, a broken value and another version, as data-model.md defines (`req:app-shell/fr-020#1`)
- [x] T004 [P] Test "The first painted frame has the theme of the device or the chosen one" as `test:app-shell/fr-003`, "A cache answers a guest with the dark theme with a page kept from a guest with the light theme" as `test:app-shell/fr-003-shared` in tests/e2e/src/shell-theme.spec.ts. Block all scripts of the application, set the cookie, and read the computed colors. Compare the bodies of two responses (`req:app-shell/fr-003#1` (tag))
- [x] T005 [P] Define the colors of both themes and the five season themes with `light-dark()`, the durations, the attributes and the visual rules of plan.md in packages/ui/src/theme.css, and check that the build keeps the function (`req:app-shell/fr-001#1` (tag))
- [x] T006 [P] Implement reading, checking, writing and renewing of the cookie, `usePreferences()` and `useEffectivePreferences()` as in data-model.md in apps/web/src/features/preferences/preferences.ts (depends on T003) (`req:app-shell/fr-020#1` (tag))
- [x] T007 [P] Implement languages, typed catalogs, the fallback and `useTexts()` in apps/web/src/features/language/languages.ts and apps/web/src/features/language/texts.ts (`req:app-shell/fr-019#1` (tag))
- [x] T008 Render the constant script in the head in apps/web/src/features/preferences/first-frame.tsx and use it in apps/web/src/routes/__root.tsx (depends on T005, T006, T004) (`req:app-shell/fr-003#1` (tag))
- [x] T009 Create the texts of the shell in apps/web/src/texts/shell.ts, and move the texts of apps/web/src/features/not-found.tsx, apps/web/src/features/unexpected-error.tsx, apps/web/src/features/platform-status/platform-status.tsx and apps/web/src/routes/index.tsx there (`req:app-shell/fr-019#1`)
- [x] T010 Create the layout with header, `<main id="content">` and places for navigation, notice and messages in apps/web/src/features/app-shell/app-shell.tsx, use it in apps/web/src/routes/__root.tsx, and remove the `<main>` of apps/web/src/routes/index.tsx and apps/web/src/routes/play.$gameId.tsx
- [x] T011 Create the page `/test/parts` and the answers of `/test/data`, both missing without the setting, in apps/web/src/routes/test.parts.tsx and apps/web/src/routes/test.data.ts

**Checkpoint**: The existing pages appear in the layout, in the theme of the device.

## Phase 3: User Story 1 - Find the way on every device (Priority: P1)

**Goal**: Every destination is reached on each device.

**Independent Test**: Visit all destinations on both sizes, with touch or mouse and with the keyboard alone.

### Tests for User Story 1

- [x] T012 [P] [US1] Test "Five entries at the bottom and a menu lead to every part of the platform on a phone" as `test:app-shell/fr-004`, "A visitor collapses the sidebar, and it stays collapsed on the next page" as `test:app-shell/fr-005`, "The window goes from 1100 to 900 pixels while a field contains text" as `test:app-shell/fr-005-resize`, "Every destination is at most two activations away" as `test:app-shell/sc-002` in tests/e2e/src/shell-navigation.spec.ts. Set the widths 320, 1023 and 1024 in the tests (`req:app-shell/fr-004#1` (tag), `req:app-shell/fr-005#1` (tag), `req:app-shell/sc-002#1` (tag))
- [x] T013 [P] [US1] Test "A visitor jumps to the content and reaches every function of the shell with the keyboard alone" as `test:app-shell/fr-007`, "The focus is at the heading after a change of the page, and going back restores the position" as `test:app-shell/fr-008`, "A visitor changes a filter, and focus and position stay" as `test:app-shell/fr-008-filter` in tests/e2e/src/shell-keyboard.spec.ts. Read the focused element and the live region, never a style alone (`req:app-shell/fr-007#1` (tag), `req:app-shell/fr-008#1` (tag))
- [x] T014 [P] [US1] Test "A page is complete at 320 pixels and with text enlarged to 200 percent" as `test:app-shell/fr-009` in tests/e2e/src/shell-small-screens.spec.ts. Check all routes of the shell, the measures of the controls and the width of the document (`req:app-shell/fr-009#1` (tag))

### Implementation for User Story 1

- [x] T015 [P] [US1] Draw the symbols of the destinations in packages/ui/src/symbols.tsx with a story in packages/ui/src/symbols.stories.tsx
- [x] T016 [P] [US1] List the destinations in apps/web/src/features/app-shell/destinations.ts, and create a page that is not open yet for each one that has no route: apps/web/src/routes/games.index.tsx, apps/web/src/routes/tournaments.index.tsx, apps/web/src/routes/rewards.tsx, apps/web/src/routes/profile.tsx, apps/web/src/routes/rankings.tsx, apps/web/src/routes/shop.tsx and apps/web/src/routes/wallet.tsx
- [x] T017 [US1] Build the bar at the bottom and the menu of the header, hidden on the play page, in apps/web/src/features/app-shell/bottom-bar.tsx and apps/web/src/features/app-shell/menu.tsx (depends on T015, T016) (`req:app-shell/fr-004#1` (tag))
- [x] T018 [US1] Build the sidebar that can be collapsed in apps/web/src/features/app-shell/sidebar.tsx (`req:app-shell/fr-005#1` (tag))
- [x] T019 [US1] Add the link that jumps to the content and the order of the focus in apps/web/src/features/app-shell/skip-link.tsx and apps/web/src/features/app-shell/app-shell.tsx (`req:app-shell/fr-007#1` (tag))
- [x] T020 [US1] Move the focus and announce the title after a change of the path in apps/web/src/features/app-shell/page-change.tsx (`req:app-shell/fr-008#1` (tag))
- [x] T021 [US1] Set the smallest target, wrapping and spacing for 320 pixels and large text in packages/ui/src/button.tsx, apps/web/src/styles.css and apps/web/src/features/app-shell/app-shell.tsx, use wool for the text of the button, and give every focus a real outline (`req:app-shell/fr-009#1` (tag))

**Checkpoint**: The platform can be explored. All its places exist.

## Phase 4: User Story 2 - See the own state (Priority: P1)

**Goal**: Balances, boosters and account are in the header.

**Independent Test**: Open a page as a guest, as a player with a booster, and while the wallet fails.

### Tests for User Story 2

- [x] T022 [P] [US2] Test "A player with 1234567 beads opens a page on a phone" as `test:app-shell/fr-006-short` in apps/web/src/features/app-shell/short-number.test.ts. Include 99 999, 100 000 and 999 999 (`req:app-shell/fr-006#1`)
- [x] T023 [P] [US2] Create a proxy before the API that lets chosen paths fail or wait in tests/e2e/src/api-proxy.ts, and start it in tests/e2e/playwright.config.ts
- [ ] T024 [P] [US2] Test "A player sees both balances and the remaining time of a booster" as `test:app-shell/fr-006`, "A guest sees how to sign in and to create an account, and no balance" as `test:app-shell/fr-006-guest`, "A player opens a page while the wallet does not answer" as `test:app-shell/fr-006-unavailable`, "The clock of the device is 1 hour ahead and a booster ends in 2 hours" as `test:app-shell/fr-006-clock`, "A booster ends while the page stays open" as `test:app-shell/fr-006-ended` in tests/e2e/src/shell-account.spec.ts. Use the clock of Playwright and accounts made by the test, and follow both entries of the account menu (depends on T023) (`req:app-shell/fr-006#1` (tag))

### Implementation for User Story 2

- [x] T025 [P] [US2] Implement the short form of numbers in apps/web/src/features/app-shell/short-number.ts (depends on T022) (`req:app-shell/fr-006#1`)
- [ ] T026 [P] [US2] Implement the remaining time from the time of the backend, with its unit test, in apps/web/src/features/app-shell/remaining-time.ts and apps/web/src/features/app-shell/remaining-time.test.ts (`req:app-shell/fr-006#1`)
- [ ] T027 [US2] Build the account area for guest, player and unavailable values, with the account menu to `/progress` and `/account`, in apps/web/src/features/app-shell/account-area.tsx, create the page that is not open yet in apps/web/src/routes/progress.tsx if progression has not added it, load it for at most 1 second in apps/web/src/routes/__root.tsx, and repeat its queries as in plan.md (depends on T025, T026) (`req:app-shell/fr-006#1` (tag))

**State of FR-006**: name, both balances with their short form, the unavailable state, the guest and the account menu are built and tested. Active boosters need 014, so T024, T026 and T027 stay open and
FR-006 has no tag. With the boosters, set `impl:app-shell/fr-006` above `AccountArea` in apps/web/src/features/app-shell/account-area.tsx, `test:app-shell/fr-006-short` in short-number.test.ts, and
`test:app-shell/fr-006`, `test:app-shell/fr-006-guest` and `test:app-shell/fr-006-unavailable` in tests/e2e/src/shell-account.spec.ts, and add the cases of a wrong clock and of an ended booster with remaining-time.ts.

**Checkpoint**: A player always knows their balance.

## Phase 5: User Story 3 - Read comfortably (Priority: P1)

**Goal**: The theme and the other preferences can be chosen.

**Independent Test**: Choose each value, reload, and look at the first frame.

### Tests for User Story 3

- [x] T028 [P] [US3] Test "Texts and controls are readable in the light, the dark and every season theme" as `test:app-shell/fr-001` in packages/ui/src/theme.test.ts. Read the values from theme.css, and calculate every pair of both tables of plan.md (`req:app-shell/fr-001#1` (tag))
- [x] T029 [P] [US3] Test "A visitor chooses the dark theme, and the open page changes at once" as `test:app-shell/fr-002`, "Preferences survive a reload, signing in and signing out" as `test:app-shell/fr-020`, "The browser refuses to store preferences" as `test:app-shell/fr-020-refused` in tests/e2e/src/shell-preferences.spec.ts. Read the lifetime of the cookie from the browser. Refuse cookies in the context for the last case. (`req:app-shell/fr-002#1` (tag), `req:app-shell/fr-020#1` (tag))

### Implementation for User Story 3

- [x] T030 [P] [US3] Add the choice of the theme to apps/web/src/features/preferences/theme-choice.tsx (`req:app-shell/fr-002#1` (tag))
- [x] T031 [US3] Build the settings page with theme, sound and motion, disabled until the start of the application, in apps/web/src/routes/settings.tsx with the texts in apps/web/src/texts/settings.ts (depends on T030) (`req:app-shell/fr-020#1`)
- [x] T032 [US3] Show both themes and the five season themes in the catalog in packages/ui/src/theme.stories.tsx and packages/ui/.ladle/components.tsx (`req:app-shell/fr-001#1`)

**Checkpoint**: Both themes are complete. This is the smallest useful delivery together with user story 1.

## Phase 6: User Story 4 - Understand what happens (Priority: P2)

**Goal**: Loading, empty, failed and offline look alike everywhere.

**Independent Test**: Put one section of the test page into each state.

### Tests for User Story 4

- [x] T033 [P] [US4] Test "Escape closes a dialog without its action, and the focus returns" as `test:app-shell/fr-010`, "The element that opened a dialog is gone when the dialog closes" as `test:app-shell/fr-010-gone` in tests/e2e/src/shell-dialogs.spec.ts. (`req:app-shell/fr-010#1` (tag))
- [x] T034 [P] [US4] Test "A notice is announced, leaves the focus alone and stays until it is closed" as `test:app-shell/fr-011`, "Five notices arrive at once" as `test:app-shell/fr-011-waiting` in tests/e2e/src/shell-notices.spec.ts. (`req:app-shell/fr-011#1` (tag))
- [x] T035 [P] [US4] Test "A placeholder of about the later size appears after 200 milliseconds" as `test:app-shell/fr-012`, "A section answers after 150 milliseconds without a placeholder flashing up" as `test:app-shell/fr-012-fast`, "A section gets no answer for 10 seconds" as `test:app-shell/fr-012-limit`, "A section without content says so and names a next step" as `test:app-shell/fr-012-empty`, "One section fails, and its button loads it again while all others work" as `test:app-shell/fr-013`, "A service is unavailable, and the section says so" as `test:app-shell/fr-013-unavailable`, "The operator closed a part, and its section says so" as `test:app-shell/fr-013-closed`, "The backend answers with the unknown code yarn_tangled" as `test:app-shell/fr-013-unknown` in tests/e2e/src/shell-sections.spec.ts. Hold and give the answers of `/test/data` in the test, and move the clock of Playwright (`req:app-shell/fr-012#1` (tag), `req:app-shell/fr-013#1` (tag))
- [x] T036 [P] [US4] Test "The connection is lost, the content stays, and the message disappears afterwards" as `test:app-shell/fr-014`, "The connection is lost after an action was sent and returns 5 seconds later" as `test:app-shell/fr-014-action` in tests/e2e/src/shell-connection.spec.ts. Count the requests that leave the browser (`req:app-shell/fr-014#1` (tag))
- [x] T037 [P] [US4] Test "The notice of the operator is above the content of every page" as `test:app-shell/fr-021`, "The settings of the operator cannot be read, and the page works without notice and address" as `test:app-shell/fr-021-missing` in tests/e2e/src/shell-operator.spec.ts. The web application of each test is new and asks a stand-in for the API, because a published notice would stay on the pages of all other tests for as long as their copy lives. Integration tests of 024 cover the way from the settings to `GET /v1/site` (`req:app-shell/fr-021#1` (tag))

### Implementation for User Story 4

- [x] T038 [P] [US4] Build the dialog in packages/ui/src/dialog.tsx with packages/ui/src/dialog.stories.tsx (`req:app-shell/fr-010#1` (tag))
- [x] T039 [P] [US4] Build the placeholder and the view of a state in packages/ui/src/skeleton.tsx, packages/ui/src/section-state.tsx and packages/ui/src/section-state.stories.tsx
- [x] T040 [P] [US4] Build the list of notices in packages/ui/src/notice-list.tsx and its queue in apps/web/src/features/app-shell/notices.tsx (`req:app-shell/fr-011#1` (tag))
- [x] T041 [P] [US4] Map the common codes to texts in apps/web/src/texts/errors.ts and tell the kinds of failures apart in apps/web/src/features/app-shell/failure.ts (`req:app-shell/fr-013#1` (tag))
- [x] T042 [US4] Build `Section` with its times and the limit for its requests in apps/web/src/features/app-shell/section.tsx (depends on T039, T041) (`req:app-shell/fr-012#1` (tag))
- [x] T043 [US4] Set the network mode of queries and mutations in apps/web/src/router.tsx, show the lost connection in apps/web/src/features/app-shell/connection.tsx, and build apps/web/src/features/app-shell/action-button.tsx (`req:app-shell/fr-014#1` (tag))
- [x] T044 [US4] Read the notice and the contact address with a limit of 1 second in apps/web/src/features/public-content/load-site.server.ts, and show them with apps/web/src/features/app-shell/site.ts, operator-notice.tsx and contact.tsx in the layout, on apps/web/src/routes/settings.tsx, in apps/web/src/features/app-shell/section.tsx and on apps/web/src/features/unexpected-error.tsx (depends on T031, T042) (`req:app-shell/fr-021#1` (tag))
- [x] T045 [US4] Export the new parts in packages/ui/src/index.ts and show each of them in apps/web/src/routes/test.parts.tsx (depends on T038, T039, T040)

**Checkpoint**: Other features can use the shared states.

## Phase 7: User Story 5 - Enjoy the knitted world calmly (Priority: P3)

**Goal**: Purl, knitted decorations, and small movements that can be switched off.

**Independent Test**: Compare the pages with and without reduced motion.

### Tests for User Story 5

- [x] T046 [P] [US5] Test "The mascot has the mood of the state and is hidden from assistive technology" as `test:app-shell/fr-015`, "The picture of the mascot cannot be loaded" as `test:app-shell/fr-015-missing` in tests/e2e/src/shell-mascot.spec.ts. Refuse the request for the picture for the second case (`req:app-shell/fr-015#1` (tag))
- [x] T047 [P] [US5] Test "Movements are short, change no layout, and layers of a parallax move by at most 12 pixels" as `test:app-shell/fr-016`, "A visitor reduces motion, and everything stands still at once" as `test:app-shell/fr-017` in tests/e2e/src/shell-motion.spec.ts. Read the running animations of the document and the way of each layer while scrolling (`req:app-shell/fr-016#1` (tag), `req:app-shell/fr-017#1` (tag))
- [x] T048 [P] [US5] Test "Cards, header and dividers have their knitted decoration in both themes, hidden from assistive technology" as `test:app-shell/fr-022`, "The device forces its own colors" as `test:app-shell/fr-022-forced` in tests/e2e/src/shell-decorations.spec.ts. Check both themes, the accessibility tree, that a click passes through, and that no text overlaps a decoration (`req:app-shell/fr-022#1` (tag))

### Implementation for User Story 5

- [x] T049 [P] [US5] Build `Mascot` with its five pictures in packages/ui/src/mascot.tsx, packages/ui/src/mascot/happy.svg, packages/ui/src/mascot/sad.svg, packages/ui/src/mascot/thinking.svg, packages/ui/src/mascot/sleeping.svg, packages/ui/src/mascot/cheering.svg and packages/ui/src/mascot.stories.tsx, and use it in packages/ui/src/section-state.tsx (`req:app-shell/fr-015#1` (tag))
- [x] T050 [P] [US5] Build the parallax and the movements, including `lift` for cards, in packages/ui/src/parallax.tsx and packages/ui/src/motion.css (`req:app-shell/fr-016#1` (tag))
- [x] T051 [P] [US5] Build the stitched edge, the band and the yarn line in packages/ui/src/decoration.css, packages/ui/src/knitted-band.tsx, packages/ui/src/yarn-line.tsx and packages/ui/src/decoration.stories.tsx (`req:app-shell/fr-022#1` (tag))
- [x] T052 [US5] Switch all movement off for the device and for the setting in packages/ui/src/reduced-motion.css, and add the choice in apps/web/src/features/preferences/motion-choice.tsx and apps/web/src/routes/settings.tsx (depends on T050, T031) (`req:app-shell/fr-017#1` (tag))
- [x] T053 [US5] Import packages/ui/src/motion.css, packages/ui/src/reduced-motion.css and packages/ui/src/decoration.css in packages/ui/src/theme.css in place of the utility `stitched` there, export the parts in packages/ui/src/index.ts, put the band below the header and the yarn line between sections in apps/web/src/features/app-shell/app-shell.tsx, give the dialog in packages/ui/src/dialog.tsx its stitched edge, and show all parts in apps/web/src/routes/test.parts.tsx (depends on T051) (`req:app-shell/fr-022#1`)

**Checkpoint**: The platform has its character.

## Phase 8: User Story 6 - Add a language later (Priority: P3)

**Goal**: A language is a list of texts.

**Independent Test**: Open pages in the test language.

### Tests for User Story 6

- [x] T054 [P] [US6] Test "The end of a season is shown in local time and in UTC" as `test:app-shell/fr-018` in apps/web/src/features/language/formats.test.ts. Use the time zones UTC, Europe/Berlin and America/Los_Angeles, the end of 2027-01 and a day with a change of the clock (`req:app-shell/fr-018#1` (tag))
- [x] T055 [P] [US6] Test "A text that is written directly into a page fails the check" as `test:app-shell/fr-019-literal` in tests/tooling/src/texts.test.ts. Run the linter with the configuration of the repository on a temporary file (`req:app-shell/fr-019#1`)
- [x] T056 [P] [US6] Test "Every visible text comes from the catalog, with its plural form" as `test:app-shell/fr-019`, "A text without a translation appears in English" as `test:app-shell/fr-019-fallback`, "The address starts with the language xx that is not offered" as `test:app-shell/fr-019-unknown`, "The pages show only marked texts in the test language" as `test:app-shell/sc-003` in tests/e2e/src/shell-language.spec.ts. Read visible texts and accessible names (`req:app-shell/fr-019#1` (tag), `req:app-shell/sc-003#1` (tag))

### Implementation for User Story 6

- [x] T057 [P] [US6] Implement numbers, dates, durations and plural forms in apps/web/src/features/language/formats.ts and `Instant` in apps/web/src/features/language/instant.tsx (depends on T054) (`req:app-shell/fr-018#1` (tag))
- [x] T058 [P] [US6] Forbid texts in pages and parts, except stories and tests, in .oxlintrc.json (`req:app-shell/fr-019#1`)
- [x] T059 [P] [US6] Add the test language with one missing text in apps/web/src/features/language/test-language.ts, and the language of the address in apps/web/src/router.tsx and apps/web/src/routes/__root.tsx (`req:app-shell/fr-019#1`)
- [x] T060 [US6] Add the choice of the language and the offer of the stored one, both only with more than one language, in apps/web/src/features/language/language-choice.tsx and apps/web/src/routes/settings.tsx (depends on T059, T031) (`req:app-shell/fr-019#1`, `req:app-shell/fr-020#1`)

**Checkpoint**: A second language needs translations and one line in the list.

## Phase 9: Polish

- [x] T061 [P] Test "The shell has no violation of WCAG that an automated check finds" as `test:app-shell/sc-001` in tests/e2e/src/shell-accessibility.spec.ts. Check the lobby, the settings page and `/test/parts` in both themes (`req:app-shell/sc-001#1` (tag))
- [x] T062 [P] Adapt tests/e2e/src/start-page.spec.ts, tests/e2e/src/game-connection.spec.ts and tests/e2e/src/button.spec.ts to the layout without changing what they prove
- [x] T063 [P] Describe layout, texts, preferences and shared parts in docs/architecture/overview.md and docs/conventions.md
- [x] T064 Go through specs/025-app-shell/quickstart.md, measure the compressed size of the shell against plan.md, and name the checks that a person still has to do
- [ ] T065 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace --feature app-shell`. All of them exit with 0

## Dependencies & Execution Order

- **Setup** and **Foundational** come first and block all stories.
- **User story 2** waits for 003, 008 and 014. All other stories can be built and released without it.
- **FR-020** can be built and used at once. Its main test needs 003.
- **FR-021** waits for 023 and 024. The rest of user story 4 does not.
- **User stories 4, 5 and 6** change the settings page and wait for that task of user story 3.
- **Polish** waits for all stories that are part of the delivery.

## Parallel Examples

- Foundational: colors, preferences and texts at the same time.
- User story 4: dialog, view of a state, notices and texts of failures at the same time, after their tests.
- After the foundation, user stories 1 and 3 can be built by two people. Both change `button.tsx` or the settings page in one task only.

## Implementation Strategy

1. **Smallest useful delivery**: phases 1, 2, 3 and 5. Visitors get navigation and both themes, and other features get a layout to build in.
2. Then user story 4, because every other page needs its states.
3. Then user story 2 as soon as accounts, wallet and boosters exist.
4. Then user stories 5 and 6.

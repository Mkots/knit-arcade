# Tasks: Lobby, Banners, Targeting, Editorial Pages and Search Engines

**Input**: Design documents from `/specs/024-lobby-content/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. A case is quoted by its name from [scenarios.md](scenarios.md).

**State**: in implementation. The Platform API and the web application are built with stand-ins, and an open task says what it waits for. The stand-ins are in
`apps/api/src/definition-modules.ts`: `openTournaments` (021) knows no tournament, `readLevel` (011) answers 1, `runningSeason` (026) is the calendar month. In
the web application, `guestSources` in `load-lobby.server.ts` asks for tournaments on pages for tests only.

## Prerequisites

The proposed decision records that the [plan](plan.md#technical-context) names have to be accepted by the owner first.

| Feature | What is needed | Kind | Start before it exists |
|---|---|---|---|
| app-shell | Layout, theme before the first frame, `<Section>`, `Parallax`, catalogs of texts, proxy for browser tests | Run time, T017 to T021, T037 | The components of today, with the texts in one file for this feature |
| game-catalog | Published games, component of the catalog, `gameTitles`, `MEDIA_PUBLIC_URL` | Run time, T010, T021, T027 | A list with the games of the local manifest, and a function that knows these |
| player-identity | Sign-in session, gateway that passes the token of a preview on from a loader, marker of the change of player, two test accounts | Run time, T015, T020, T024, T031, T032, T034 | Guests only. User story 3 waits |
| progression, seasons | `levelOf`, `seasonOf`, name and theme of the running season | Run time, T010, T043 | Functions that return level 1 and a fixed season |
| tournaments | `GET /v1/tournaments`, and the function `openTournaments` | Run time, T019, T027 | The section is left out, and a target of this kind counts as not public |
| daily-quests, daily-rewards, wallet | Their reading requests | Run time, T020 | The daily block is left out |
| content-management | Transport with proof of the administrator, audit, `siteSettings`, size of a picture in bytes, conversion of its text into blocks | Run time in production, T010, T043, T055, T059 | The tests call the module through a helper with a test key. The contract of the documents is enough for both sides |
| platform-quality | Type of page for the lobby and editorial pages, budgets | Development, T059 | Not needed before |

## Phase 1: Setup

- [x] T001 [P] Write the schemas of `contracts/definitions.md` and `contracts/http-api.md` in packages/contracts/src/content.ts and export them from packages/contracts/src/index.ts
- [x] T002 [P] Add the setting `WEB_ORIGIN` with its test, unless player-identity added it, to apps/web/src/config.server.ts and apps/web/src/config.server.test.ts, to .env.example, turbo.json and tests/e2e/playwright.config.ts
- [x] T003 [P] Add the address `/live` in apps/web/src/routes/live.ts, and use it in the health check together with `WEB_ORIGIN` in infrastructure/stacks/web.yaml (depends on T002)

## Phase 2: Foundational

**Purpose**: Content can be accepted, stored and selected. It blocks every story.

- [x] T004 Create `content_entry` and `content_preview` of data-model.md in packages/database/src/migrations/<next>-create-content.ts, packages/database/src/migrate.ts and packages/database/src/generated/types.ts
- [x] T005 [P] Test "A banner with a title of 61 characters is refused with its reason, and one of 60 is accepted" and every other limit of a banner and a tile with the values next to it in apps/api/src/modules/content/check-document.test.ts, test:lobby-content/fr-005 (`req:lobby-content/fr-005#1`) (tag)
- [ ] T006 [P] Test "A banner is there for its audience, levels and time only" with levels 9, 10, 20 and 21 and instants at both ends, test:lobby-content/fr-002, and "Six banners apply and the first five by priority, range, start and identifier are shown", test:lobby-content/fr-003 in tests/integration/src/content.test.ts, the order also in apps/api/src/modules/content/select-content.test.ts (`req:lobby-content/fr-002#1`, `req:lobby-content/fr-003#1`) (tag). **Waits for** progression. The tests exist and have no tag of `req:lobby-content/fr-002#1`
- [x] T007 Test "Two banners with priority 50, one without a range and one for levels 10 to 20" in apps/api/src/modules/content/select-content.test.ts, test:lobby-content/fr-003-range (`req:lobby-content/fr-003#1`)
- [x] T008 [P] Check banners and promo tiles and collect all reasons in apps/api/src/modules/content/check-document.ts (`req:lobby-content/fr-005#1`) (tag)
- [x] T009 [P] Write the pure selection and order in apps/api/src/modules/content/select-content.ts (`req:lobby-content/fr-002#1`, `req:lobby-content/fr-003#1`) (tag)
- [x] T010 Accept, replace and withdraw entries in apps/api/src/modules/content/publish.ts, read the lobby in apps/api/src/modules/content/read-lobby.ts, and answer `GET /v1/lobby` in apps/api/src/modules/content/routes.ts, mounted in apps/api/src/app.ts and apps/api/src/main.ts
- [x] T011 [P] Write the helper that publishes and withdraws content of a test in tests/e2e/src/content.ts, with the clock of the API in tests/e2e/src/api-server.ts
- [x] T012 [P] Use the proxy of app-shell in tests/e2e/src/api-proxy.ts, or create it if that feature is not there, so that a test can delay and refuse requests of the web application by path, and start it in tests/e2e/playwright.config.ts

**Checkpoint**: a published banner is in the answer of `GET /v1/lobby`.

## Phase 3: User Story 1 - Arrive in the lobby (P1)

**Goal**: The start page is the lobby with its fixed sections. **Independent test**: open it as a guest and a player on both projects, and reach a game with the keyboard only.

- [ ] T013 [US1] Test "A guest sees banners, tournaments, games and promo tiles in this order, without scripts", test:lobby-content/fr-001, "Without any published banner, the built-in one leads to the games", test:lobby-content/fr-004, and "A visitor moves through the banners with the keyboard and hears the position", also with a single banner, test:lobby-content/fr-007, in tests/e2e/src/lobby.spec.ts (`req:lobby-content/fr-001#1`, `req:lobby-content/fr-004#1`, `req:lobby-content/fr-007#1`) (tag). **Waits for** tournaments and the daily block. The tests exist, and the one of the order has no tag
- [x] T014 [US1] Test "The picture of a banner answers with 404", test:lobby-content/fr-005-picture, and "A visitor scrolls past a banner, once without and once with reduced motion", also that the text stands still, test:lobby-content/fr-005-motion, in tests/e2e/src/lobby.spec.ts (`req:lobby-content/fr-005#1`)
- [ ] T015 [US1] Test "Running tournaments come before scheduled ones, at most four", test:lobby-content/fr-009, "No tournament is running or scheduled", test:lobby-content/fr-009-empty, "A tournament ended a minute ago and is still being closed", test:lobby-content/fr-009-closing, and "A player sees quests, calendar and refill of today, and a guest sees no daily block", also that nothing was claimed, test:lobby-content/fr-010, in tests/e2e/src/lobby.spec.ts (`req:lobby-content/fr-009#1`, `req:lobby-content/fr-010#1`) (tag). **Waits for** tournaments, daily quests, daily rewards and wallet
- [ ] T016 [US1] Test "Everything in the lobby is reachable at 320 pixels with the keyboard only" in tests/e2e/src/lobby.spec.ts, test:lobby-content/sc-003 (`req:lobby-content/sc-003#1`) (tag). **Waits for** the daily block. The test exists without its tag
- [x] T017 [P] [US1] Show the built-in banner in apps/web/src/features/lobby/built-in-banner.tsx (`req:lobby-content/fr-004#1`) (tag)
- [x] T018 [P] [US1] Show banners as a list that scrolls and snaps, with both pictures, their parallax and controls, in apps/web/src/features/lobby/banners.tsx (`req:lobby-content/fr-007#1`) (tag), as (`req:lobby-content/fr-005#1`) demands
- [x] T019 [P] [US1] Show the tournaments and their empty state in apps/web/src/features/lobby/active-tournaments.tsx (`req:lobby-content/fr-009#1`) (tag)
- [ ] T020 [P] [US1] Show quests, calendar and refill of today in apps/web/src/features/lobby/daily-block.tsx (`req:lobby-content/fr-010#1`) (tag). **Waits for** daily quests, daily rewards
- [x] T021 [US1] Load all sources at the same time in apps/web/src/features/public-content/load-lobby.server.ts, put the sections in their order in apps/web/src/features/lobby/lobby.tsx, and replace the start page in apps/web/src/routes/index.tsx (`req:lobby-content/fr-001#1`) (tag)
- [x] T022 [US1] Keep the status line and the behaviour of the start page of today: move the tag of `req:engineering-foundation/fr-007#1` to apps/web/src/features/lobby/lobby.tsx, and adapt the texts of tests/e2e/src/start-page.spec.ts without changing what they state

**Checkpoint**: the lobby is useful with banners and games alone.

## Phase 4: User Story 2 - Announce something to the right people (P1)

**Goal**: Content appears and disappears without a release. **Independent test**: publish with different conditions, set the clock, and compare visitors.

- [ ] T023 [US2] Test "A banner with an address of another site as its target is refused", test:lobby-content/fr-006, and "The first of six banners leads to a cancelled tournament", test:lobby-content/fr-006-replacement, in tests/integration/src/content.test.ts (`req:lobby-content/fr-006#1`) (tag). **Waits for** tournaments. The tests exist without their tags
- [ ] T024 [US2] Test "A player reaches level 10 while the lobby is open, with a banner for levels 10 to 20", test:lobby-content/fr-002-level, "The only banner leads to a game that was hidden an hour ago", test:lobby-content/fr-004-target, and "Four of five promo tiles are shown, and without any the section is left out", test:lobby-content/fr-008, in tests/e2e/src/lobby.spec.ts (`req:lobby-content/fr-008#1`) (tag), also for (`req:lobby-content/fr-002#1`, `req:lobby-content/fr-004#1`). **Waits for** progression, for the case of the level. The other two are done
- [x] T025 [P] [US2] Test "A withdrawn banner is gone for a player at the next load and for a guest after 90 seconds at most" with a clock, one request for many visitors and the pause after a failure, in apps/web/src/features/public-content/load-lobby.server.test.ts, test:lobby-content/fr-012 (`req:lobby-content/fr-012#1`) (tag)
- [x] T026 [US2] Test "A new banner reaches players at the next load and guests within 90 seconds without a restart" in tests/e2e/src/lobby.spec.ts, test:lobby-content/sc-002 (`req:lobby-content/sc-002#1`) (tag)
- [x] T027 [US2] Look up the targets of all candidates and leave out those that are not public in apps/api/src/modules/content/read-lobby.ts, and allow only the listed targets in apps/api/src/modules/content/check-document.ts (`req:lobby-content/fr-006#1`) (tag)
- [x] T028 [P] [US2] Create `createPublicCopy`, which 005-game-catalog uses too, in apps/web/src/public-copy.server.ts, or extend it if that feature came first: fresh for 30 seconds, one shared request, a pause of 5 seconds after a failure, removal after a 404 (`req:lobby-content/fr-012#1`) (tag)
- [x] T029 [US2] Show promo tiles in apps/web/src/features/lobby/promotions.tsx, and use the store for guests in apps/web/src/features/public-content/load-lobby.server.ts (`req:lobby-content/fr-008#1`) (tag)

**Checkpoint**: an editor can announce something for a chosen group and time.

## Phase 5: User Story 3 - Never see the page of somebody else (P1)

**Goal**: Everybody gets their own lobby. **Independent test**: alternate visitors through one shared store.

- [x] T030 [P] [US3] Write the store that keeps responses as their headers allow, with `Vary`, in tests/e2e/src/shared-store.ts
- [x] T031 [US3] Test "Guest pages may be stored and contain no preference, and pages of players may not be stored" with cookies for both themes, test:lobby-content/fr-011, "A request has an expired sign-in session", test:lobby-content/fr-011-expired, and "A guest loads the lobby, signs in and goes back within 60 seconds", also for signing out, test:lobby-content/fr-011-back, in tests/e2e/src/lobby-separation.spec.ts (`req:lobby-content/fr-011#1`) (tag)
- [ ] T032 [US3] Test "A guest and two players get only their own lobby from one shared store in 300 requests" in tests/e2e/src/lobby-separation.spec.ts, test:lobby-content/sc-001 (`req:lobby-content/sc-001#1`) (tag). **Waits for** progression, for players of different levels. The test exists without its tag
- [x] T033 [US3] Decide the header of every response, with a smaller time that a route may give, in apps/web/src/features/caching/cache-policy.ts with its unit test apps/web/src/features/caching/cache-policy.test.ts, and apply it in apps/web/src/server.ts (`req:lobby-content/fr-011#1`) (tag)
- [x] T034 [US3] Read the marker of player-identity, and load a page again that the browser kept from before a sign-in or sign-out, in apps/web/src/features/account/player-change.ts, which player-identity built (depends on T033) (`req:lobby-content/fr-011#1`)

**Checkpoint**: this story has to be done before the lobby shows data of a player in production.

## Phase 6: User Story 7 - Use the lobby while something is broken (P1)

**Goal**: One broken part does not take the others with it. **Independent test**: stop one part after the other.

- [x] T035 [US7] Test "One failed section offers to try again and recovers alone", test:lobby-content/fr-013, "The tournaments answer after 5 seconds", test:lobby-content/fr-013-slow, and "The backend is down: a guest sees the last content with a remark, and a player the built-in banner with a message", test:lobby-content/fr-014, in tests/e2e/src/lobby.spec.ts (`req:lobby-content/fr-013#1`, `req:lobby-content/fr-014#1`) (tag)
- [x] T036 [P] [US7] Test "The backend has been down for 59 minutes, and then for 61", test:lobby-content/fr-014-age, and "The web application starts while the backend is down", with its status, test:lobby-content/fr-014-start, in apps/web/src/features/public-content/load-lobby.server.test.ts (`req:lobby-content/fr-014#1`)
- [x] T037 [US7] Limit each source to 2 seconds, use kept answers of at most 1 hour, choose the status of the response, and show remark and failed sections in apps/web/src/features/public-content/load-lobby.server.ts, apps/web/src/public-copy.server.ts and apps/web/src/features/lobby/lobby.tsx (depends on T028, T033) (`req:lobby-content/fr-013#1`, `req:lobby-content/fr-014#1`) (tag)

**Checkpoint**: all stories of priority P1 work.

## Phase 7: User Story 4 - Read about the platform and its rules (P2)

**Goal**: Published pages with links in the footer. **Independent test**: publish, change and withdraw the page about privacy.

- [ ] T038 [US4] Test "A page is published, replaced and withdrawn, and the footer follows", test:lobby-content/fr-015, "Two pages for the address help are published at the same time", test:lobby-content/fr-015-taken, and "Every page gets notice, contact address and season, and works without them", test:lobby-content/fr-021, in tests/integration/src/content.test.ts (`req:lobby-content/fr-015#1`, `req:lobby-content/fr-021#1`) (tag). **Waits for** seasons, for the information of every page. The tests of the pages are done
- [x] T039 [P] [US4] Test "Every allowed element of a page is shown, and any other one is refused", test:lobby-content/fr-016, and "A page has a link that starts with javascript:", test:lobby-content/fr-016-link, in apps/api/src/modules/content/check-document.test.ts (`req:lobby-content/fr-016#1`) (tag)
- [x] T040 [P] [US4] Test in the browser that a page with every element is readable, that its footer link disappears after the withdrawal, and that pages work without `GET /v1/site`, in tests/e2e/src/editorial-pages.spec.ts (`req:lobby-content/fr-015#1`, `req:lobby-content/fr-016#1`, `req:lobby-content/fr-021#1`)
- [x] T041 [US4] Check pages and their blocks in packages/contracts/src/content.ts (`req:lobby-content/fr-016#1`) (tag)
- [x] T042 [US4] Keep the slug fixed and unique in apps/api/src/modules/content/publish.ts, and answer `GET /v1/pages/{slug}` in apps/api/src/modules/content/read-page.ts and apps/api/src/modules/content/routes.ts (`req:lobby-content/fr-015#1`) (tag)
- [x] T043 [US4] Answer `GET /v1/site` in apps/api/src/modules/content/read-site.ts and apps/api/src/modules/content/routes.ts (`req:lobby-content/fr-021#1`) (tag)
- [x] T044 [P] [US4] Render the blocks in apps/web/src/features/editorial-pages/page-text.tsx, without any HTML from the content (`req:lobby-content/fr-016#1`)
- [x] T045 [US4] Load pages with the copies and answer 503 when it is not known whether one exists in apps/web/src/features/public-content/load-page.server.ts and apps/web/src/routes/pages.$slug.tsx, and read `GET /v1/site` in apps/web/src/features/public-content/load-site.server.ts for the notice of app-shell and the links in apps/web/src/features/editorial-pages/footer-links.tsx and apps/web/src/routes/__root.tsx (depends on T028) (`req:lobby-content/fr-015#1`, `req:lobby-content/fr-014#1`, `req:lobby-content/fr-021#1`)
- [x] T046 [P] [US4] Draft the five pages with the content that the assumptions of the specification name, including the anonymous measurement of loading times, in docs/content/starter-pages.md, marked as a draft that the owner has to approve

## Phase 8: User Story 5 - Be found (P2)

**Goal**: Search engines and shared links read the right data. **Independent test**: read each type of page without scripts and compare it with the table.

- [x] T047 [P] [US5] Test "Each route says what the table of the specification says about its listing" over the generated routes in apps/web/src/features/search-engines/listing.test.ts, test:lobby-content/fr-017 (`req:lobby-content/fr-017#1`) (tag)
- [x] T048 [P] [US5] Test "The site map has exactly the listed pages, and the rules for programs name it", also after a game was hidden, test:lobby-content/fr-019, and "The site map is read while the backend is down and nothing was kept", test:lobby-content/fr-019-outage, in apps/web/src/features/search-engines/sitemap.test.ts (`req:lobby-content/fr-019#1`) (tag)
- [x] T049 [P] [US5] Test "The lobby opened with additional parameters has one canonical address without them, a title, a description and data for shared links", and the same for an editorial page, without scripts in tests/e2e/src/search-engines.spec.ts, test:lobby-content/fr-018 (`req:lobby-content/fr-018#1`) (tag)
- [x] T050 [US5] Write the table of listed routes in apps/web/src/features/search-engines/listing.ts and set `X-Robots-Tag` in apps/web/src/server.ts (depends on T033) (`req:lobby-content/fr-017#1`) (tag)
- [x] T051 [US5] Build title, description, canonical address, data for shared links and structured data from one object in apps/web/src/features/search-engines/describe-page.ts, and use it in apps/web/src/routes/index.tsx and apps/web/src/routes/pages.$slug.tsx (depends on T045) (`req:lobby-content/fr-018#1`) (tag)
- [x] T052 [US5] Build the site map in apps/web/src/features/search-engines/sitemap.ts, and answer both addresses in apps/web/src/routes/sitemap[.]xml.ts and apps/web/src/routes/robots[.]txt.ts (depends on T028, T043) (`req:lobby-content/fr-019#1`) (tag)

## Phase 9: User Story 6 - Check a draft before it is public (P2)

**Goal**: A draft in its real place, for 10 minutes. **Independent test**: create, open, wait and look for the draft on all public pages.

- [x] T053 [US6] Test "A preview link is opened after 9 and after 11 minutes", and a changed link, in tests/integration/src/content.test.ts, test:lobby-content/fr-020-expired (`req:lobby-content/fr-020#1`)
- [x] T054 [P] [US6] Test "A draft is only visible through its preview, which says that it is one" for a banner, a tile and a page, with lobby, site map and headers, in tests/e2e/src/editorial-pages.spec.ts, test:lobby-content/fr-020 (`req:lobby-content/fr-020#1`) (tag)
- [x] T055 [US6] Create, read and delete previews in apps/api/src/modules/content/previews.ts, and answer `GET /v1/preview` in apps/api/src/modules/content/routes.ts (`req:lobby-content/fr-020#1`) (tag)
- [x] T056 [US6] Show the preview with its bar and headers in apps/web/src/routes/preview.$token.tsx and apps/web/src/features/editorial-pages/preview-bar.tsx (depends on T033, T044) (`req:lobby-content/fr-020#1`)

## Phase 10: Polish

- [x] T057 [P] Describe the module, the copies of public answers and the rules for storing pages in docs/architecture/overview.md and docs/architecture/data.md
- [x] T058 [P] Add the lobby, an editorial page, the site map and `/live` to the check of production in tests/production/src/platform.spec.ts
- [ ] T059 Follow specs/024-lobby-content/quickstart.md with the real CMS and with the budgets of the feature platform-quality, and correct what differs. **Waits for** platform-quality. The forms of the CMS exist
- [ ] T060 Run `pnpm verify`, `specknit lint` and `specknit trace --feature lobby-content`, and expect all three to pass

## Dependencies

- Setup and Foundational come first. T004 needs nothing from T001 to T003, but its phase waits for them.
- User story 1 comes before the others in practice, because they show their results in the lobby. The order inside of the code is named at the tasks.
- User story 3 has to be released together with the daily block of user story 1.
- User story 7 uses the copies of user story 2 and the headers of user story 3. User stories 5 and 6 use the pages of user story 4.
- Tests of a story come before its implementation and fail first.

## Parallel Work

- T001 and T002 together.
- T017, T018, T019 and T020 are four components in four files.
- T047, T048 and T049 are three files of tests.
- After phase 6, one person can work on pages and another one on the site map until T052.

## Smallest Useful Delivery

Phases 1 to 3 with guests only: the lobby with banners and games, without the daily block. Then user story 2, and user story 3 before players see their own data.

# Implementation Plan: Lobby, Banners, Targeting, Editorial Pages and Search Engines

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

**State**: in implementation. [tasks.md](tasks.md) says what is open.

## Summary

A module `content` of the Platform API keeps the version in force of every banner, promo tile and page, and selects them for a visitor and an instant. The web application renders the lobby from five independent sources, keeps the
last public answers in its memory for an outage, and decides in one place what a browser or another store may keep. A table of routes decides what search engines may list.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Hono, Kysely, Zod in `apps/api`. TanStack Start, TanStack Query, React, Tailwind CSS in `apps/web`. No new one

**Storage**: PostgreSQL, two tables in the schema `platform`. Pictures in RustFS under `public/cms/`, written by the CMS. Nothing in Valkey

**Testing**: Vitest for rules and stores, Testcontainers for PostgreSQL, Playwright with Chromium on `desktop` and `phone`

**Target Platform**: The production server, and browsers from a width of 320 pixels

**Project Type**: Web application with a backend

**Performance Goals**: The budgets for the lobby and editorial pages in the feature platform-quality. `GET /v1/lobby` is part of its limits for reading data

**Constraints**: A page waits at most 2 seconds for its data. The kept public answers take at most 16 MB

**Stack and decisions**: [Web](../../.specify/memory/stack.md#web), [Backend](../../.specify/memory/stack.md#backend), [Data](../../.specify/memory/stack.md#data), [Testing](../../.specify/memory/stack.md#testing), [Production](../../.specify/memory/stack.md#production). Accepted:
[ADR-0003](../../.specify/memory/adr/0003-render-the-web-application-with-tanstack-start.md), [ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md), [ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md), [ADR-0020](../../.specify/memory/adr/0020-expand-the-schema-first-and-migrate-in-a-one-off-container.md), [ADR-0021](../../.specify/memory/adr/0021-store-objects-in-a-dedicated-rustfs.md).
**Accepted by the owner on 2026-12-27, after this plan was written**: [ADR-0029](../../.specify/memory/adr/0029-manage-content-and-operations-with-payload-cms-4-in-its-own.md), [ADR-0030](../../.specify/memory/adr/0030-publish-from-the-cms-as-versioned-commands-of-the-platform.md),
[ADR-0031](../../.specify/memory/adr/0031-keep-accounts-in-the-platform-api-and-their-sessions-in-a.md), [ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md)

**Scale/Scope**: Up to 200 published banners and tiles, 500 pages, 100 visitors at the same time, 3 new pages and 3 new addresses for programs

## Constitution Check

Checked against version 1.0.0, which was in force until 2026-12-27.

| Principle | Result |
|---|---|
| I. Specification First | Pass. The edge cases are decided in the specification |
| II. Verification Is Evidence | Pass. The suites exist and are expected sources already |
| III. Modular by Capability | Pass. One module of the Platform API, without knowledge of HTTP in its rules. The CMS as a process of its own needs amendment 2.0.0, which the feature content-management waits for. This module can be built and tested before |
| IV. Server Authority | Pass. Selection and checks run on the backend. The web application keeps answers, but never decides who may see one: only answers for guests are kept |
| V. Games Are Independent and Untrusted | Not affected. The lobby links to games and loads none |
| VI. Strict and Explicit TypeScript | Pass. Documents, answers and settings are parsed with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. Lobby and pages are complete without scripts and stay useful during an outage |

The check after the design has the same result.

## Design

### Module `content`

| Function | Effect |
|---|---|
| `applyDefinition(tx, { kind, id, version, document, actor })`, in three entries of `DefinitionKind` | Checks the document against [its rules](contracts/definitions.md) and collects every reason. Writes the row of [`content_entry`](data-model.md#content_entry). A document `null` withdraws |
| `createPreview(tx, { kind, id, version, document, actor })` | Checks the document, deletes expired previews, stores the new one, returns the address and its end |
| `readLobby(tx, { accountId?, locale, instant })` | Selection for one visitor |
| `readPage(tx, { slug, locale })`, `readPreview(tx, { token, locale, instant })`, `readSite(tx, { locale, instant })` | One answer each. `readSite` uses `siteSettings` of content-management and the running season of seasons |

The first two run in the transaction that content-management opens, so that its audit entry is committed with the effect. It has checked version, repetition and permission before. `applyDefinition` inserts the row or locks it with `for update`, and compares the slug.
A unique violation of the slug is answered with `not_unique`, after a return to a savepoint: of two pages for the same address that are published at the same time, the second transaction waits for the first at the unique index and is refused. No other lock is taken.

### Selection

`selectContent(entries, visitor, instant)` is a pure function:

1. Keep the entries whose audience, range of levels and time fit. The level comes from `levelOf` with `seasonOf(instant)`. If it fails, the error is logged and entries with a range are left out.
2. Sort by priority descending, by the number of levels in the range ascending with 60 for no range, by start descending with no start last, by identifier ascending.
3. Look up the targets of the sorted entries in one call for each kind: `gameTitles` of game-catalog, `openTournaments` of tournaments, and the published pages. Leave out entries whose target is not public.
4. Take the first five banners and the first four tiles.

The lookup covers all candidates, so an entry that is left out is replaced by the next one. The query reads the published entries whose time fits by an index. They are few, so nothing is cached in the Platform API, and a
publication is visible with the next request.

### Page of the lobby

The server requests these sources at the same time, each with a limit of 2 seconds:

| Section | Source | For guests kept as public copy |
|---|---|---|
| Banners, promo tiles | `GET /v1/lobby` | yes |
| Tournaments | `GET /v1/tournaments` with `state=running` and with `state=scheduled`, each with `limit=4`, the first four of both. `running` contains no tournament that is being closed | yes |
| Games | `GET /v1/games` through the component of game-catalog | yes |
| Daily block | `GET /v1/quests`, `GET /v1/calendar`, `GET /v1/wallet` | never |
| Notice, footer | `GET /v1/site` | yes, for all visitors |

Each source gives a value with a status: `current`, `kept` or `failed`. Every section is a `<Section>` of app-shell. A failed one has a button that requests this source again through the gateway. The three sources of the daily block fail one by one.
TanStack Query owns the data in the browser. The query of the banners never refreshes while the page is open, and the loader asks again when the visitor comes back to the lobby.

The section with the first banner loads its picture with high priority, all others only when they come near. Both pictures are in one `picture` element with the boundary of 1024 pixels of app-shell. Text is next to or above the picture on
a color of the theme and never inside of the picture, so it stays readable without it. Width and height are set, so nothing around it moves. The picture alone is a layer of `Parallax` of app-shell. It is 12 pixels larger than its frame on each moving side, which cuts it off, so no
gap appears. Reduced motion is handled by app-shell.

The banners are a list in a region with a name, which scrolls sideways and snaps. It works with touch and without scripts. Buttons for the next, the previous and each single banner appear when scripts run and there are two or more. Each banner has the text
"2 of 5" for assistive technology. Nothing moves by a timer.

The statement about the platform of the start page of today stays in the lobby as its status line. `/` keeps the heading with the brand.

### Caching

One function decides the header `Cache-Control` of every page, in `apps/web/src/features/caching/cache-policy.ts`. `apps/web/src/server.ts` applies it to all responses:

| Condition | Answer |
|---|---|
| The request has the cookie of a sign-in session, whatever it contains | `private, no-store` |
| The route is not marked as shareable, or the status is not 200 | `private, no-store` |
| A section is `kept` or `failed` | `private, no-store`, so that the return of the backend is visible at once |
| Otherwise | `public, max-age=N` and `Vary: Cookie`. `N` is 60, or a smaller number that the route gives. 0 means `private, no-store` |

Shareable are the lobby, the editorial pages, the site map and the rules for programs. Other features mark their own routes, and their loader may give a smaller `N`. The page of the season does this shortly before the season ends. For a shareable route without a session cookie, the loader gets no other cookie: it reads a request object that has only the address. So neither theme nor language nor
sound can reach the page. app-shell applies them in the browser before the first frame.

For guests, `createPublicCopy` in `apps/web/src/public-copy.server.ts` keeps answers by address and language: fresh for 30 seconds, usable for 1 hour. The function is shared with [game-catalog](../005-game-catalog/plan.md#copy-in-the-web-application), and whichever feature is built first creates it.
Later than 30 seconds, the first visitor asks again and the others wait for the same request. If it fails, an entry of at most 1 hour is used as `kept`, and the backend is not asked again for 5 seconds, so that an outage does not make each page wait. A 404 removes the entry. This feature
keeps the lobby, the information for every page, two lists of tournaments and each page that `GET /v1/site` names. Another address is asked but never kept, so invented ones do not fill the memory. The clock is an argument. Data for players never pass through this store.

A start or an end is therefore visible after at most 30 + 60 seconds.

### Going back in the browser

A browser can show a page from its memory without a request, whatever the headers say. The feature player-identity owns a marker of the change of player: it changes with each start and end of a sign-in session, clears the data in the browser and loads
open pages again. This feature only reads it, in `apps/web/src/features/account/player-change.ts`. Each page remembers the marker of its start. When the event `pageshow` says that the page came from memory and the marker differs, the page is hidden at once and loaded again.

### Outage

| Situation | Lobby | Editorial page | Status |
|---|---|---|---|
| CMS down | As before, because nothing asks it | As before | 200 |
| Backend down, copy of at most 1 hour | Guests: copy with a remark. Players: built-in banner, message, games by game-catalog | Copy with a remark, for everybody | 200 |
| Backend down, no or older copy, but games that were read later | Built-in banner, message, games | Message with a button | 200 for the lobby, 503 for the page |
| Backend down, nothing there | Built-in banner, message | Message with a button | 503 with `Retry-After: 30` |

A page of which it is not known whether it exists gets 503 and never 404. So "the web application starts while the backend is down" leads to the last line. So does an outage of 61 minutes, because the copy of the games ends after 1 hour as well.

**Consequence for the operation**: the health check of the container of the web application asks `/` today. With a 503 there, an outage of the backend would take the web application out of the proxy. It gets the address `/live`, which only says that the process
answers, and the definition of the stack uses it.

### Editorial pages and previews

`/pages/{slug}` renders blocks with one component for each kind. Text is always a text node. An address is built from a target, or was checked to be `https` twice: at the publication, and again by the schema when the web application reads the answer. Links to other sites get `rel="noopener"`.

`/preview/{token}` asks `GET /v1/preview`. A banner or a tile appears as the first entry in a lobby for guests, a page in its place. A bar at the top says "Preview, not public" with the time of its end. The answer has `private, no-store`, `noindex` and
`Referrer-Policy: no-referrer`, and the site map does not know the route.

### Search engines and shared links

`apps/web/src/features/search-engines/listing.ts` has the table of FR-017 by route. `server.ts` sets `X-Robots-Tag: noindex` for every response whose route is not in it, whose status is not 200, or whose loader says so, for example for a finished tournament. A test walks through the generated list of routes and compares each with the specification.

`describePage` builds title, description, canonical address, data for shared links and structured data from one object, so that they cannot differ. The origin comes from the setting `WEB_ORIGIN` of the web application, which player-identity needs as well, never from the request. The lobby describes itself as `WebSite`, an
editorial page as `WebPage`. The description of a game belongs to game-catalog. In structured data, `<` is written as `\u003c`.

`/sitemap.xml` is built from `GET /v1/site`, `GET /v1/games` and `GET /v1/tournaments` through the same store as the lobby. If one of the three has neither a current nor a kept answer, the response is 503: a partial list would say that pages are gone. `/robots.txt` is fixed: everything is
allowed except `/api/`, and the address of the site map.

If a second language is offered, each listed page names its other languages. Until then nothing is written for this.

### From the start page of today

1. The migration creates two empty tables, which expands the schema only.
2. The Platform API gets the module. Without content, the lobby shows the built-in banner.
3. The web application replaces the start page. The tag of the requirement about the start page of engineering-foundation moves with its behaviour to the lobby. Its tests get the new texts and keep their statements.
4. The texts of the interface are in `apps/web/src/texts/lobby.ts`. The sections for tournaments and the daily block appear when their features exist. Until then their source is not requested.
5. The owner writes the five pages from the draft in `docs/content/starter-pages.md` and publishes them.

An earlier release of the web application works with the newer schema and API, so it can return at any time.

### Observability

| Event | Level | Fields |
|---|---|---|
| Content accepted, withdrawn, refused | info | kind, id, version, codes of the reasons |
| Level could not be read for the selection | warn | requestId |
| Source of a page failed or was too slow | warn | source, durationMs, kept or not |
| Backend is available again | info | seconds of the outage |

Neither the token of a preview nor the content of a document is logged. Administrators find who published what in the audit of content-management.

### Loss of data

Valkey is not used. If the web application restarts, only its copies are lost. After a restore of PostgreSQL to an earlier time, content that was published later is missing until the CMS sends it again, as content-management describes it.

## Test Strategy

| Layer | What is observed | Data | Time |
|---|---|---|---|
| Unit, `apps/api` | Selection, order and checks of documents, also with every limit and the values next to it | Objects in the test | Instant is an argument |
| Unit, `apps/web` | Choice of the headers, life of a copy, outage of the loader, site map, table of routes | Answers of a fake backend | Clock is an argument, steps of 59 and 61 minutes without waiting |
| Integration | Answers of the Platform API after publications, two at the same time, previews | PostgreSQL in a container, one schema for each file, documents from a builder | The API gets a clock that the test sets |
| End to end | What a visitor sees with and without scripts, on both projects, with one part stopped or slow | Published through the module with the test key, unique slugs for each test | Clock of the API set by its test process. The age of kept copies is not tested here |

`tests/e2e/src/api-proxy.ts` of app-shell stands between the web application and the API. A test tells it to delay, refuse or pass requests by path. `tests/e2e/src/shared-store.ts` is a small proxy that keeps responses exactly as their headers allow, including `Vary`. It proves that the headers are right, and not only that they are there.
Tests remove their content afterwards, because one worker shares the database.

SC-002 waits for real time, at most 90 seconds, by asking until the banner appears. SC-001 uses two accounts of player-identity with different levels; the requests alternate by a fixed seed.

### Edge cases and where they are solved

| Case | Solved by |
|---|---|
| A player reaches level 10 while the lobby is open, with a banner for levels 10 to 20 | No refresh of the query, new request at the next load |
| Two banners with priority 50, one without a range and one for levels 10 to 20 | Step 2 of the selection |
| The only banner leads to a game that was hidden an hour ago | Step 3, then the built-in banner |
| The picture of a banner answers with 404 | Text outside of the picture, fixed size |
| The first of six banners leads to a cancelled tournament | Step 3 before step 4 |
| A visitor scrolls past a banner, once without and once with reduced motion | `Parallax` around the picture, frame of a fixed size |
| A tournament ended a minute ago and is still being closed | `state=running` of tournaments |
| No tournament is running or scheduled | Empty state of the section |
| A guest loads the lobby, signs in and goes back within 60 seconds | Marker and `pageshow`, `Vary: Cookie` |
| A request has an expired sign-in session | First line of the table of headers, `viewer: guest` |
| The tournaments answer after 5 seconds | Limit of 2 seconds for each source |
| The backend has been down for 59 minutes, and then for 61 | Age in the store of public copies |
| The web application starts while the backend is down | Last line of the table of outages |
| Two pages for the address help are published at the same time | Unique index of published slugs |
| A page has a link that starts with javascript: | Closed form of `href` |
| The site map is read while the backend is down and nothing was kept | 503 instead of a partial list |
| A preview link is opened after 9 and after 11 minutes | `expires_at` |

## Project Structure

### Documentation (this feature)

```text
specs/024-lobby-content/
├── spec.md, edges.md, scenarios.md
├── plan.md, research.md, data-model.md, quickstart.md, tasks.md
├── checklists/requirements.md
└── contracts/
    ├── definitions.md     # Documents of the kinds banner, promotion, page
    └── http-api.md        # /v1/lobby, /v1/pages, /v1/site, /v1/preview
```

### Source Code (repository root)

```text
packages/contracts/src/content.ts                    # Schemas of both contracts
packages/database/src/migrations/<next>-create-content.ts
apps/api/src/modules/content/
├── routes.ts                                        # The four requests
├── check-document.ts, check-document.test.ts        # Rules of the documents
├── select-content.ts, select-content.test.ts        # Selection and order
├── publish.ts, previews.ts                          # Writing
└── read-lobby.ts, read-page.ts, read-site.ts        # Reading
apps/web/src/
├── server.ts, config.server.ts                      # Headers, WEB_ORIGIN
├── public-copy.server.ts                            # Shared with game-catalog
├── routes/index.tsx                                 # Lobby
├── routes/pages.$slug.tsx, routes/preview.$token.tsx
├── routes/sitemap[.]xml.ts, routes/robots[.]txt.ts, routes/live.ts
└── features/
    ├── caching/cache-policy.ts
    ├── public-content/load-lobby.server.ts, public-content/load-page.server.ts, public-content/load-site.server.ts
    ├── lobby/lobby.tsx, banners.tsx, built-in-banner.tsx, promotions.tsx, active-tournaments.tsx, daily-block.tsx
    ├── editorial-pages/page-text.tsx, footer-links.tsx, preview-bar.tsx
    └── search-engines/listing.ts, describe-page.ts, sitemap.ts
infrastructure/stacks/web.yaml                       # Health check, WEB_ORIGIN
docs/content/starter-pages.md                        # Draft of the five pages
tests/integration/src/content.test.ts
tests/e2e/src/
├── api-proxy.ts of app-shell, shared-store.ts, content.ts
└── lobby.spec.ts, lobby-separation.spec.ts, editorial-pages.spec.ts, search-engines.spec.ts
```

**Structure Decision**: one module in the Platform API and small directories by purpose in the web application, as today. Banners stay in `apps/web` because only the lobby uses them.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | | |

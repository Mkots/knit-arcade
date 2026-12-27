# Implementation Plan: Game Catalog

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

A module `game-catalog` of the Platform API accepts definitions of games and categories, keeps every accepted version in PostgreSQL, and answers which games are offered. The web
application renders the catalog and the page of a game from a short copy of these answers, and hands the choice of a visitor to the play page. The file with manifests stays as the source
for games that the catalog never published.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26, ES modules

**Primary Dependencies**: Hono, Kysely, Zod, React, TanStack Start, Router and Query. Nothing new

**Storage**: PostgreSQL, three tables in the schema `platform`. No data in Valkey

**Testing**: Vitest, Testcontainers, Playwright with axe

**Target Platform**: Linux servers, and current browsers from 320 pixels width

**Project Type**: A module of the API, and two routes of the web application

**Performance Goals**: The budgets of 028 for the page types catalog and page of a game. A read of the catalog needs at most two queries

**Constraints**: At most 100 games and 20 categories. Guest pages are the same for everybody. A change is visible after at most 90 seconds

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web), [backend](../../.specify/memory/stack.md#backend),
[data](../../.specify/memory/stack.md#data), [testing](../../.specify/memory/stack.md#testing). Accepted:
[ADR-0003](../../.specify/memory/adr/0003-render-the-web-application-with-tanstack-start.md),
[ADR-0004](../../.specify/memory/adr/0004-build-the-backend-as-a-hono-modular-monolith.md),
[ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0013](../../.specify/memory/adr/0013-treat-every-game-as-untrusted-by-the-platform.md),
[ADR-0020](../../.specify/memory/adr/0020-expand-the-schema-first-and-migrate-in-a-one-off-container.md). **Proposed, needs acceptance by the owner before implementation**:
[ADR-0030](../../.specify/memory/adr/0030-publish-from-the-cms-as-versioned-commands-of-the-platform.md) for definitions, and
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md) for texts.

**Scale/Scope**: 1 module, 3 tables, 2 HTTP requests, 2 kinds of definitions, 2 routes, 2 commands

## Constitution Check

| Principle | Result |
|---|---|
| I. Specification First | Pass. Every edge case has a requirement and a result |
| II. Verification Is Evidence | Pass. All tests are in suites that report already |
| III. Modular by Capability | Pass. One module with explicit functions, no new process and no new package. Definitions arrive from the CMS, which is a process of its own only under the proposed version 2.0.0. The module itself does not depend on it |
| IV. Server Authority | Pass. The API decides what is offered and playable. The web application only presents it |
| V. Games Are Independent and Untrusted | Pass. Only the address of a game is known, never its code. The origin is checked at acceptance, at each read and when the frame is opened |
| VI. Strict and Explicit TypeScript | Pass. Documents, answers and files are parsed with Zod |
| VII. Accessible, Server-Rendered Interfaces | Pass. Text and filter work without scripts, and the pages stay useful without the backend |

Checked again after the design: no violation. The amendment 2.0.0 is not needed for this feature, except for the CMS as the sender (023).

## Design

### Module

`apps/api/src/modules/game-catalog/index.ts` exports exactly these functions. The composition root registers the first two for their kinds.

| Function | Result |
|---|---|
| `applyGame(tx, publication)`, `applyCategory(tx, publication)` | `{ status: "accepted", version }` or `{ status: "refused", reasons }`. Both are the `applyDefinition` of their [kind](../023-content-management/contracts/publications.md#interface-inside-of-the-platform-api) |
| `requirePlayableGame(tx, gameId)` | `{ status: "playable", gameId, version, module, maxScore, minDurationSeconds }` or `{ status: "not_playable" }`. The caller answers its own code |
| `gameVersion(tx, gameId, version)` | Manifest, module and limits of an accepted version, also of a withdrawn game, or `undefined` if the origin is not trusted now |
| `publishedGames(tx)` | Identifiers, titles and category of all offered games |
| `gameTitles(tx, gameIds)` | Title, state, capabilities and `offered` for each known identifier that was published once |

`isOffered(state, entryUrl)` is the only place with the rule "published and trusted". It gets the trusted origins as an argument from the composition root.

### Accepting a definition

023 checks the proof, the form of the document and the order of versions, opens the transaction and writes the audit entry. The module gets a parsed document. It holds the order of versions for its own
rows as well, because the command for development calls it directly, and because no mistake elsewhere may bring back an older game. In the open transaction:

1. Select the rows with this `document_id` or this identifier `for update`, ordered by `id`.
2. If the document has a row: an equal version with equal content is answered as accepted, without further checks. A lower version, or an equal one with other content, is
   refused with `version_outdated`.
3. Collect all reasons: category, protocol, capabilities, origin, identifier and state. None hides another.
4. With a reason, answer `refused`. Nothing was written.
5. Otherwise write `game` and `game_version`. `first_published_at` is set once.

Two first publications of the same identifier meet at the unique keys. The later one gets a violation, rolls back to a savepoint and starts again once, and then sees the row. So "A second document uses the identifier of an existing game"
gives `not_unique` in every order, and "Version 7 arrives after version 8 was accepted" gives `version_outdated`. "A definition has an unknown category and an origin that is not trusted" gives two reasons.

Categories work in the same way, without states and origins.

### Withdrawal and locks

`requirePlayableGame` takes a shared lock on the row of the game until the start of the session commits. A definition needs an exclusive one. For "A game is hidden while a paid session is being charged" this means: if
the start came first, the definition waits and the session exists; if the definition came first, the start waits, reads `hidden`, and nothing is charged.

The transaction of a definition locks only rows of the catalog and adds an audit entry. It never waits for an account or a wallet, so the shared lock can be taken at any point of the start without a deadlock.

A session stores `gameId` and the version. `gameVersion` answers with that version, whatever the state is now, so "A player reconnects to an open paid session after the game was hidden" works, also with a new address. The only
exception is an origin that is no longer trusted.

### Trusted origins

`TRUSTED_GAME_ORIGINS` becomes a setting of the API as well, with the same name and format as today in the web application. `MEDIA_PUBLIC_URL`, the address before the path of a picture, is new. Both are read at the start. For "The origin of a published game is removed from the
trusted origins" the operator changes the setting and restarts the API. All reads use `isOffered`, so the game is gone from the catalog and from every start at once. The API logs a warning for each published game that is not offered for this
reason. The web application still checks the origin before it opens a frame (001), so its list has to be changed too. The runbook says so.

### Copy in the web application

`createPublicCopy({ read, now, freshSeconds: 30, usableSeconds: 3600 })` in `apps/web/src/public-copy.server.ts`:

| Situation | Answer |
|---|---|
| Copy younger than 30 seconds | The copy |
| Older or missing, the read succeeds | The new answer |
| The read fails, the copy is at most 1 hour old | The copy, marked `outdated` |
| The read fails otherwise, as in "The backend is down and the last copy is 61 minutes old" | `unavailable`: status 503 with `retry-after: 30`, and a page that offers to try again |

Only the list and the pages of known games are kept, for each language. `not_found` is never kept, so invented identifiers do not fill the memory. A page for guests has `cache-control: public, max-age=60`, together at most 90 seconds. A request with a cookie of a sign-in
session gets `private, no-store`. 024 uses the same function for its content.

If the copy is outdated, the launch panel offers only the demo.

### Pages

- `/games` shows cards and the filter. The filter consists of links to `/games?category={id}`, so it needs no script. A filtered page has `noindex` and the canonical address `/games`. For "The address names a category that does not exist" the
  whole catalog is rendered without a chosen filter.
- The cover of a card is a little larger than its frame and moves inside of it by at most 8 pixels while the card is hovered or has the focus. This is CSS with `transform` and the durations of 025, whose rules for reduced
  motion switch it off: "A visitor with reduced motion points at a card". The layout does not change, and touch screens show the cover standing still.
- `/games/{gameId}` renders text, pictures and the frame of the launch panel on the server. `withdrawn` renders the title and the notice with status 200 and `noindex`. For a player with an open paid session in this
  game, it also has the way back to it, filled in the browser like the launch panel. For "A game that was only ever accepted as hidden is opened" the API answers 404,
  and the page is the common one for missing addresses.
- Ranking, achievements and tournaments are three components with one TanStack Query request each, in the browser. Each is a `<Section>` of 025 with its states for loading, empty, failure and retry. "The ranking does not answer for 10 seconds" ends
  in the error state of this section by the limit of `<Section>`, and nothing else waits for it.

| Section | Request | Shown |
|---|---|---|
| Ranking | `/leaderboards/games/{gameId}` (016) | First 10 of up to 50 |
| Achievements | `/achievements`, limited to the game (012) | All, with progress for players |
| Tournaments | `/tournaments` (021) | `state=running`, `gameId` and `limit=3`, in the order of the answer. 021 does not count a tournament in the state `closing` as running, which gives "A tournament has ended and its result is not determined yet". Nothing if there is none |

### Launch panel

`LaunchPanel` is exported from `apps/web/src/features/game-catalog/launch-panel.tsx` with the properties `game`, of which it needs `id` and `title`, and optional `tournamentId`. The route `/games/{gameId}` never passes a tournament. The page of a tournament (021) renders the
panel for one of its games and passes its own identifier, which the choice then carries: "A player chooses a stake on the page of a tournament". A demo never carries one.

The demo button is rendered on the server. The part with stakes depends on the visitor, so it is filled in the browser for a page of a player and is a static invitation for guests. It reads the balance (008) and the open session (007) and has one of these states:

| State | Shown |
|---|---|
| Guest | What an account adds, links to sign in and register that carry the path of this page |
| Reading | Placeholder. The demo is ready |
| Ready | The balance and the four stakes. "A player with 60 beads opens the launch panel" can choose 10, 20 and 50, and 100 is disabled with its reason |
| Balance too small | "A player with 9 beads opens the launch panel": link to the refill in the wallet |
| Open session | "A player has an open paid session in another game": the title of that game and a link to its play page |
| Unreadable, or outdated copy | A message, and no stake |

For every player the panel has a link to `/sessions`, the past sessions of 007.

Choosing makes one `LaunchChoice` with a new key in the pure function `make-choice.ts`, which gets the tournament as an argument, and navigates to `/play/{gameId}` with it in the state of the history entry. Name and schema exist once, in `apps/web/src/features/play/launch-choice.ts` of 006. The buttons do nothing from the first activation until the page
changes. The charge, a refused start with its reason, an open session after a reload, and an address without a choice belong to the [play page](../006-game-integration/plan.md#opening-the-play-page). If an administrator
switched paid sessions off, the play page says so as well.

### Games from the file

`findGame` of the web application asks the catalog first. A game that it finds has `source: "catalog"` or `source: "file"`, so that the play page can tell them apart:

| Answer of the catalog | Result |
|---|---|
| `offered` | The manifest of the catalog |
| `withdrawn` | Not available. The file is not read, as in "A game is in the file and was hidden in the catalog" |
| `not_found` | The entry of the file with `source: "file"`, if there is one. The play page then opens it directly as a demo, without a choice. Otherwise unknown |
| No answer and no copy | Temporarily unavailable |

The import reads the file with the schema of the manifest and inserts the named games with version 0 and `on conflict do nothing`. It has never been published, so the file keeps serving it until the first definition is published. Today the only file in production has the
sandbox, which stays there. So no operation for production is built. If a real game ever exists only in the file, its definition can also be written anew, and the import is a help for operators of other installations.

### Search engines

The route sets title, description, canonical address and preview picture through the common function of 024. `video-game-data.ts` builds the structured data from the same values that the page shows, and escapes `<` so that a text cannot end the script element.

### Failures and observation

| Event | What happens |
|---|---|
| PostgreSQL is down | 503 `unavailable`. The web application uses its copy |
| Valkey is empty or down | No effect. The module does not use it |
| The API restarts | No effect. No state in memory |
| The web application restarts | The copies are gone. The next request reads again |

Logs with constant messages: `definition accepted` and `definition refused` (kind, identifier, version, codes of the reasons), `published game not trusted` (identifier), `catalog copy used` (age in seconds). No texts, no names.

### Transition

1. The migration only adds tables. The release before keeps running with it.
2. The API gets its two settings and is deployed. Without definitions the catalog is empty.
3. The web application is deployed. `/play/sandbox` works as before from the file.
4. Categories and games are published. From then on the catalog decides about them.

## Test Strategy

| Layer | Observed | Data, time, isolation |
|---|---|---|
| Unit, `apps/api`, `apps/web` | Form of a document at each limit and one step beyond it. Copy at 30 seconds, 60 and 61 minutes. Order of sources of `findGame`. Structured data | Documents from one valid example with one change. The clock is an argument |
| Integration | Answers, rows and HTTP responses. Locks with two real connections: one holds its transaction open, the test waits until `pg_locks` shows the other one waiting, then commits | PostgreSQL in a container, a database for each file. The suite imports `@knit-arcade/api/game-catalog`, the exported functions, because 007 and 023 that call them come later. Trusted origins are arguments, so a removed one needs no restart |
| End to end, `desktop` and `phone` | What a guest and a player see, with the keyboard and without scripts. axe in both themes. Requests to the API counted | Production builds. Definitions through `definitions:apply`. Answers of 007, 008, 012, 016 and 021 are set by the test at the gateway, so that slow and failing ones can be shown. The clock of the browser is set for the 10 seconds |

The change within 90 seconds is tested by waiting for the new content for at most 30 seconds plus the time of a request, and by checking that the page may be stored for at most 60 seconds.

## Project Structure

### Documentation (this feature)

```text
specs/005-game-catalog/
├── spec.md
├── edges.md
├── scenarios.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── tasks.md
├── checklists/requirements.md
└── contracts/
    ├── definitions.md
    └── http-api.md
```

### Source Code (repository root)

```text
apps/api/src/
├── modules/game-catalog/
│   ├── index.ts               # The functions for other modules
│   ├── check-game.ts          # All reasons against a parsed document
│   ├── apply-game.ts          # Transaction of a definition
│   ├── apply-category.ts
│   ├── offered.ts             # Published and trusted
│   ├── playable-game.ts       # requirePlayableGame, gameVersion
│   ├── read-catalog.ts        # List, titles
│   ├── read-game.ts           # One game: offered, withdrawn, not found
│   ├── import-games.ts
│   └── routes.ts
├── apply-definitions.ts       # Command for development and tests
└── import-games.ts            # Command of the operator
apps/web/src/
├── public-copy.server.ts
├── features/game-catalog/     # Catalog, page, launch panel, sections, structured data, texts
├── features/game-frame/       # find-game.server.ts asks the catalog first
└── routes/                    # games.index.tsx, games.$gameId.tsx
packages/contracts/src/game-catalog.ts  # Documents and answers
packages/database/src/migrations/<next>-create-game-catalog.ts
infrastructure/games/definitions.local.json
tests/integration/src/         # game-definitions, game-withdrawal, game-catalog, game-page, import-games
tests/e2e/src/                 # catalog, catalog-outage, -accessibility, -keyboard, -freshness, game-page, launch-panel, game-search
```

**Structure Decision**: The structure of the architecture overview. The API may import `packages/game-protocol` from now on, because versions, capabilities and the rule for addresses are defined there. `fallow.toml` and the
[overview](../../docs/architecture/overview.md#at-build-time) are changed together with it.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | | |

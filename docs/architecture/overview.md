# Architecture

The reasons are in the [decision records](../../.specify/memory/adr/). This page shows how the parts fit together **today**. What is designed
and not built yet is at the [end](#designed-and-not-built).

## At run time

```mermaid
flowchart LR
  subgraph browser[Browser]
    page[Page of the platform<br/>game-host]
    subgraph frame[Sandboxed iframe, other origin]
      game[Game<br/>game-sdk]
    end
    page <-->|game protocol<br/>postMessage| game
  end
  web[apps/web<br/>TanStack Start]
  api[apps/api<br/>Hono]
  pg[(PostgreSQL<br/>authoritative)]
  vk[(Valkey<br/>ephemeral)]
  static[Static files of a game]
  rules[apps/game-server<br/>one process for each game]

  page -->|pages| web
  page -->|/api| web
  web -->|identity of the player| api
  page -->|state of the backend| api
  page <-->|play protocol<br/>WebSocket| rules
  rules -->|start, lease and result<br/>internal port| api
  game -->|loads| static
  api --> pg
  api --> vk
  api -->|SMTP| mail[Mail server]
```

Games have no connection to the API. Whatever a game needs from the platform goes through the protocol, where the platform checks
the sender, the shape and the capability of each message.

The page passes the commands of a game on to the Game Server, and its states back to the game, without understanding them. The Game Server
knows no player, price or balance. A ticket that the API has signed says which game a paid session may play, and only the API turns the result into
beads. Without a ticket, the Game Server offers a demo that nobody else hears of.

| Part | Responsibility | Not its responsibility |
|---|---|---|
| `apps/web` | Rendering, navigation, state of the interface, hosting frames, its own runtime configuration | Business rules, access to the stores |
| `apps/api` | Business rules, authority over data, health | Rendering |
| `apps/game-server` | The rules and the result of every game, one process for each | Players, prices, stores, the meaning of a result |
| `apps/cms` | Drafts, administrators, roles, tokens and schedules, see [below](#the-cms) | Data of the platform, which it only reaches through the API |
| `apps/cms-cli` | The commands of `knit-cms`, a client of the CMS in one executable file | Rules about content |
| `apps/game-demo` | One game alone on the computer of a developer | Being part of a release |
| `apps/game-sandbox` | Stand-in for a game in development and tests | Being a game |
| `packages/contracts` | Schemas of the HTTP API that web and API share | Logic |
| `packages/database` | Connection, migrations, generated types | Business queries, which belong to their module in the API |
| `packages/error-reports` | What a report of an error may contain | Sending it, which the SDK of each application does |
| `packages/game-protocol` | Messages, versions, capabilities, manifests | Windows, frames, frameworks |
| `packages/play-protocol` | Messages between the page and the Game Server | The content of commands and states |
| `packages/game-module` | The contract of the rules of a game, repeatable chance, and tests for every module | Any game |
| `packages/game-tickets` | Signing and checking tickets | Who may play |
| `packages/game-sdk` | The end of the game | Anything about the host |
| `packages/game-host` | The end of the platform, frames and their lifecycle | Anything about the SDK, React |
| `packages/ui` | Theme and shared components | Knowledge of features |
| `packages/properties` | Generated cases of a rule, their repetition, and the clock of a test | Any rule |
| `tests/services` | Containers with the stores of a suite, and the refusal of production | What a suite checks |
| `tests/browser` | The platform, its helpers and the configuration for all tests in a browser | Any test |
| `tests/e2e`, `tests/e2e-*` | Tests in a browser: the platform, the CMS, and one suite for each game | The rules of a game in detail |
| `tests/evidence` | Results of the long runs, and what a release needs besides them | Running the suites of a pull request |
| `tests/load` | Players and visitors for a copy of the platform, and the verdict about its capacity | Production |
| `tests/simulation` | Seasons of simulated players with the rules of the platform, and the verdict about the economy | Changing a number of the economy |
| `tests/pages` | Budgets of pages and scripts, and their measurement | Measuring real visits |

## At build time

```mermaid
flowchart TD
  web[apps/web] --> contracts & host[game-host] & protocol[game-protocol] & ui & reports[error-reports]
  api[apps/api] --> contracts & database & protocol & reports & tickets[game-tickets]
  cms[apps/cms] --> contracts & reports
  cli[apps/cms-cli] --> contracts
  rules[apps/game-server] --> contracts & reports & tickets & play[play-protocol] & module[game-module] & modules
  demo[apps/game-demo] --> host & rules
  sandbox[apps/game-sandbox] --> sdk[game-sdk] & reports
  games[games/*] --> sdk
  games -->|only its messages| modules[games/*/server]
  modules --> module
  sdk --> protocol
  host --> protocol & play
```

An import that is not in this picture fails `pnpm analyze`. The zones are in [`fallow.toml`](../../fallow.toml), forbidden packages in
[`tools/fallow-rules.jsonc`](../../tools/fallow-rules.jsonc), and [tests](../../tests/tooling/src/boundaries.test.ts) prove that both
work.

Internal packages export their TypeScript sources. There is no build step between them, and the applications bundle what they use.

## A module of the backend

The API is one process. A business capability gets a directory:

```text
apps/api/src/modules/<capability>/
├── routes.ts        # HTTP: parse, call, answer
├── <operation>.ts   # The rules. No import from Hono
└── <operation>.test.ts
```

[`main.ts`](../../apps/api/src/main.ts) creates connections and passes them to the modules. A module calls another one through the
functions it exports, not through its tables. `identity` has the accounts, `wallet` the value of the players, `outbox` the events between modules,
`administration` what the CMS publishes and commands, with the switches and the audit, `content` banners, promo tiles and pages, `shop` the items with
their prices and owners, `exchange` the way from stitches to beads, `daily-rewards` the calendar, the bundles and the boosters, `loyalty` the
stitches for play, `player-profile` the
looks and results that everybody sees, `tournaments` entries, standings and prizes, `seasons` the calendar, the definitions of seasons, their closing and the multiplier of a player, `progression` the XP and
levels of a season, `daily-quests` three goals for each player and day, `achievements` goals in three tiers, `leaderboards` the rankings of seasons and games, `game-storage` one document for each player and game, with the rules that it shares with the demos through
`packages/game-protocol`, `game-sessions` the paid sessions from their charge to their settlement or refund, and `web-vitals` counts of how fast pages were at real visits. Its route is the only one that never learns who the player is.

`game-sessions` never imports a feature that takes part in a session. [`main.ts`](../../apps/api/src/main.ts) passes in a `SessionStartGuard`, which can refuse a start for a tournament, and the
list of `SettlementParticipant`, whose grants belong to the settlement. The Game Server reports to it over the internal listener, which no other network can reach. The tickets with which a
browser plays a paid session are signed by the API and checked by the Game Server, in `packages/game-tickets`.

Only `shop` decides who owns an item. Another module that gives one calls `grantItem` in its own transaction, after it has locked the account and then
the wallet. Whoever has the item gets stitches instead. The starter set and the rewards of the first levels come with the platform, as definitions in
`platform-items.ts` with their pictures in `apps/web/public/items`. Everything else is published.

Only `daily-rewards` grants a reward of stitches, boosters, beads or items. Another module calls `grantBundle` in its own transaction with the key of what
is rewarded. The bundle locks the account and then the wallet, so the caller must not hold a wallet without the account. The same key never pays twice, and
each source may only contain what the specification lists for it. `effectiveBooster` answers which booster counted at an instant. Amounts and prices are
rules in the code. The definition of kind `calendar` only has texts and pictures.

`loyalty` grants the stitches for play: as the first participant of a settlement for the spend and the active day, and as a consumer of
`tournament.finalized` for the entries. Each grant keeps its base and its factors, so its amount can be calculated again from the row alone, and the same cause
never pays twice. While the season before is not final, a grant counts with the smallest multiplier and is marked as provisional. `season.finalized` creates a
run, and a loop pays the differences afterwards, one account in each transaction.

Only `progression` gives XP. Another module calls `awardXp` in its own transaction with the instant and the key of the cause, after it has locked at most the account. The
same key counts once, the season follows from the instant, and every level that is reached is rewarded at once through `grantBundle`. A level is never stored,
because it follows from the XP. The items of the levels come from the definition of kind `level-track` that the season names, or from the default track in the code.

`daily-quests` chooses the quests of a day in pure functions, from the settled sessions of the 14 days before. The first request or the first settled session of a day creates
them. Progress is never added up. It is computed again from the sessions of the day, under the lock of the account, so a repeated or late event cannot change it. The bundle and
the XP belong to the same transaction. The definition of kind `quest-template` only has the text of a kind of quests and its switch.

`achievements` counts settled sessions, levels and tournaments from their events, once for each event and account, and grants a new tier through `grantBundle` and `awardXp` in the same
transaction. `rules.ts` decides what counts, without the database. The definitions of kind `achievement` come from the CMS and from `first-set.ts`, and their rules never change once they are
accepted. The profile reads `highestTiers`.

`seasons` closes a month without any action of a person. A loop asks every 30 seconds whether a session, a tournament or an event of the ended season is open, in this order, because
each of them can only cause the next one. Then one transaction writes the results, makes the multipliers of the next season final and publishes `season.finalized`. `main.ts` passes in the
questions, the XP and the order of the players, so `seasons` imports none of the modules behind them. Nobody can force a closing. What to do when it waits is in the
[runbook](../infrastructure/deployment.md#a-season-is-not-closed).

`leaderboards` only reads what others decided, and nothing depends on it except for the closing of a season, which takes its `seasonOrder`. The ranking of a season lives in Valkey and
[survives its loss](data.md#rankings).

`exchange` posts both currencies in one transaction of the ledger, with a daily limit that only counts its own table. Its rate and limit are constants
in `rules.ts`, which has no other dependency, and there is no function for the other direction.

`player-profile` counts settled sessions and keeps the places in tournaments, both from events. The sessions stay the truth, and
`pnpm --filter @knit-arcade/api statistics:rebuild` calculates the statistics again, with `--account <id>` for one player. Every other list that shows
players gets nickname, avatar and frame from `publicPlayers`, with one call for up to 100 of them, and shows them with `PlayerBadge`.

`tournaments` takes part in a paid session as guard and as participant. An entry holds the tournament with a shared lock, and whatever ends or changes it takes the lock alone,
so nobody enters or starts an attempt while it closes. The entries lie in an account of the ledger with the identifier of the tournament until they become prizes or are returned. A loop
looks every 5 seconds for tournaments whose time is over, waits for their open sessions, and pays all prizes in one transaction. Attempts are the truth for the standings, and Valkey only
keeps a copy for 3 seconds. The order of the locks is account, tournament, start of a session, entry, wallet. `openTournaments`, `tournamentNames` and `hasOpenTournaments` answer
other modules.

## The catalog of games

The module `game-catalog` holds what administrators publish about games and categories: the whole document of the version in force, and each version of a game that was
accepted. A game is offered while it is published **and** its origin is in `TRUSTED_GAME_ORIGINS`, which only the operator can change. `offered.ts` has this rule once.
Whoever starts a paid session asks `requirePlayableGame` in the same transaction, so that a withdrawal and a charge cannot cross.

The web application asks for the list and for one game, and keeps both like [other public content](#public-content-and-who-may-keep-it). The launch panel on the page of a game
hands one choice to the play page through the history of the browser, and charges nothing. The play page asks the catalog first. The file with manifests only serves games that
the catalog never published, such as the sandbox. `pnpm --filter @knit-arcade/api games:import <file> <game>...` takes games of such a file into the catalog as hidden
ones, and the first definition of a game replaces what was imported. The design is in [the plan of the feature](../../specs/005-game-catalog/plan.md).

## The frame of the pages

The root route of the web application renders `AppShell` once around every page: header, navigation, `<main>`, notices and the message about a lost
connection. A page only renders its content, with one `<h1>`.

| Part | Where |
|---|---|
| Layout, navigation, notices, sections with their states, buttons for actions | `apps/web/src/features/app-shell` |
| Choices of the visitor, in one cookie. The server never reads it, so a page is the same for every guest | `apps/web/src/features/preferences` |
| Language of the address, typed texts, formats of numbers and times | `apps/web/src/features/language`, `apps/web/src/texts` |
| Themes and parts without texts and data | `packages/ui` |

A destination whose feature does not exist yet has a page that says so. With `WEB_TEST_PAGES=true`, `/test/parts` shows every shared part, and `/en-XA`
shows the pages in a language that marks each text. Both are refused in production. The design is in [the plan of the feature](../../specs/025-app-shell/plan.md).

## Public content and who may keep it

The module `content` decides which banners and promo tiles a visitor gets. The web application asks all sources of a page at the same time, waits at most 2 seconds
for each, and keeps the answers that are the same for everybody in memory: fresh for 30 seconds, and for one hour as a stand-in while the API is down. What the API says
about a player is never kept.

| Decision | Where |
|---|---|
| `Cache-Control` of every answer. A page is private unless its loader says that it is the same for all guests | `apps/web/src/features/caching/cache-policy.ts`, applied in `server.ts` |
| What a page for guests may know: its address, and no cookie or language of the browser | The same |
| Which pages search engines may list. Every other one says `noindex` | `apps/web/src/features/search-engines/listing.ts` |
| Title, description, canonical address, data for shared links | `describe-page.ts` next to it. A new listed page uses `describeListedPage` |
| Copies of public answers | `apps/web/src/features/public-content` |

A new page that others may keep calls `describeFreshness` in its loader. `/live` says that the process answers, and nothing about the API.
The design is in [the plan of the feature](../../specs/024-lobby-content/plan.md).

## The CMS

`apps/cms` is Payload CMS with a schema of its own. It holds drafts, administrators, roles and schedules, and decides nothing about players or their value.
Everything else goes to the internal listener of the API: publications, and below `/internal/v1/admin` what administrators ask and command. Each request has a signed proof
that names the person and their permissions, and the API checks it again. [The contracts](../../specs/023-content-management/contracts/admin-api.md) have the details.

| Part | Where |
|---|---|
| Accounts, roles, sign-in, and `requires`, the access control of everything | `apps/cms/src/administrators` |
| Documents of all kinds, their versions, publications and schedules | `apps/cms/src/documents`, `apps/cms/src/publications` |
| The text of a page: what the editor offers, and its conversion into the blocks of the contract and back | `apps/cms/src/documents/rich-text-field.ts`, `apps/cms/src/documents/rich-text.ts` |
| Access tokens: their strategy with the closed list of addresses, their endpoints and their page | `apps/cms/src/access-tokens` |
| Documents as JSON and the description of the kinds, for programs | `apps/cms/src/documents/draft-endpoints.ts`, `apps/cms/src/documents/describe-kinds.ts` |
| Pages for players, tournaments, switches and the audit | `apps/cms/src/views` |
| Endpoints behind these pages, and the client of the API | `apps/cms/src/platform` |

A kind with a preview has a button for it beside "Publish". The platform stores the saved version for ten minutes and answers with the address, see [the preview of drafts](../../specs/024-lobby-content/contracts/http-api.md).

Programs use the CMS with a personal access token, and only reach documents, publications and pictures. A token has the permissions that both it and its owner have at the
moment of the request, and an address that is not on the list treats it as nobody. [`knit-cms`](../cms-cli.md) is such a program. It shares only the schemas in
`packages/contracts` with the CMS, see [the contract](../../specs/029-cms-cli/contracts/cms-api.md).

Nobody can register. `pnpm --filter @knit-arcade/cms administrator:create` creates the first administrator and prints a link for the password, and refuses if an administrator exists. In production it is a [command of the operator](../infrastructure/deployment.md#the-first-release-of-the-cms).
All others are invited in the panel. There are two audits, one in each schema, because an entry is written in the transaction of what it describes. The CMS never writes a reason about a player.

## Accounts

The browser never talks to the API as a player. It calls `/api/v1/…` of the web application, which checks the origin, turns the cookie of the session into a
header, proves itself with `GATEWAY_KEY`, and passes the request on. The [contract](../../specs/003-player-identity/contracts/gateway.md) has the details.

`apps/api/src/modules/identity` owns everything about an account. Three things connect it with the other modules:

- `requireActiveAccount` locks the account and refuses if it is blocked or deleted. Every operation that spends or grants something on request of a
  player begins with it.
- An `AccountParticipant` creates, exports and removes the data of its module in the transaction of the account, and can refuse a deletion. A module with data
  about players adds its participant in `apps/api/src/account-participants.ts`. Without it, exports and deletions have a gap, and
  `all-modules.test.ts` fails as soon as the module has a table with accounts.
- `account.closed` tells the others after a deletion.

Emails are rows in PostgreSQL, written together with their cause. A loop in the API sends them, so no request waits for the mail server.

## Games

[The life of a frame](../../specs/001-engineering-foundation/contracts/game-protocol.md) is: create, handshake, connected, closed. The
platform refuses a game before it loads anything if its origin is not trusted or is the origin of the platform. Closing sends
`session.ended`, stops listening at once, and removes the frame after a quarter of a second, so that the game can still receive that
message.

A game with the capability `play` has a session: a demo, or a paid one that begins when the game says that it is ready. The frame, the session and its
result belong to `packages/game-host`, and the page around them to `apps/web/src/features/play`. The game never connects to the Game Server: the
page relays its commands and the views, adds the ticket, which the game never sees, and drops whatever does not have the shape of the protocol. A
lost connection has 60 seconds to return. The
[play protocol](../../specs/022-game-server/contracts/play-protocol.md) and the [methods for games](../../specs/006-game-integration/contracts/game-protocol-methods.md)
have the details.

Memory Grid is the first game. Its client in `games/memory-grid` draws the last view that it got and sends the numbers of selected cards. Its rules in
`games/memory-grid/server` never send the motif of a closed card. `pnpm --filter @knit-arcade/memory-grid demo` plays it without the platform.

Meteor Rush in `games/meteor-rush` draws with Phaser between the two latest views, and knows only two commands: a target for the ship, and a stop. Its rules in
`games/meteor-rush/server` move everything in steps of 50 milliseconds. Texts, buttons and questions are elements of the page above the field. The rules also export
`./reference-players`, three programs that play at different levels of skill.

Dungeon Run has the same two parts in `games/dungeon-run`. Its client draws the floor with PixiJS and has all texts and buttons beside the picture, so the
picture is never needed. Its rules send the current floor and nothing about the next ones. It is the first game that saves something: a journal, which
decides nothing. `pnpm --filter @knit-arcade/dungeon-run demo` plays it without the platform.

[games/README.md](../../games/README.md) says how to add one.

## Designed and not built

The head of each specification says what is not implemented yet. What is left changes this picture as follows:

| Today | Designed | Record |
|---|---|---|
| The CMS only runs on the computers of developers and in tests | It is in production at `cms.knit-arcade.win`, in a network that only the API shares | [ADR-0029](../../.specify/memory/adr/0029-manage-content-and-operations-with-payload-cms-4-in-its-own.md) |
| The browser may call the API | It calls the web application, which passes requests on | [ADR-0031](../../.specify/memory/adr/0031-keep-accounts-in-the-platform-api-and-their-sessions-in-a.md) |

[The design](../design/README.md) has the parts, their contracts, the economy and the order of the work.

## Related

- [Data, transactions and recovery](data.md)
- [Production](../infrastructure/architecture.md)
- [Conventions](../conventions.md)
- [Technology stack](../../.specify/memory/stack.md)

# Design Foundations

The agreements that more than one feature relies on: words, identifiers, units, time, ownership, transactions and events. A rule about
behaviour is not here. It is in the specification of the feature that owns it, and this page only says which one that is.

> **State**: designed, not built. What works today is in the [architecture overview](../architecture/overview.md).

## Words

| Term | Meaning | Never call it |
|---|---|---|
| **Guest** | A visitor without a signed-in account | anonymous user |
| **Player** | A person with an account | user, customer |
| **Administrator** | A person with an account in the CMS. Never the same record as a player | admin player |
| **Bead** | Smallest unit of the virtual currency. Plural: beads. Has no money value | coin, credit |
| **Stitch** | Smallest unit of loyalty points. Plural: stitches | loyalty coin |
| **Frame session** | The time between opening and closing a game in its frame. This is the `sessionId` of the [game protocol](../../specs/001-engineering-foundation/contracts/game-protocol.md) | game session |
| **Game session** | One attempt at a game with one result. Several can follow each other in one frame session | round, match |
| **Paid session** | A game session of a player that a stake paid for | real game |
| **Demo session** | A game session without account, value, storage, progress and ranking. Exists only in the Game Server | trial |
| **Stake** | The price of a paid session, chosen by the player | bet, wager |
| **Continue** | A purchase that lets the same game session go on after a defeat | revive |
| **Extra attempt** | A new paid session with the same game, stake and tournament, bought from inside of the frame | retry |
| **Spend** | Stake plus all applied continues of one settled session | cost |
| **Score** | The raw result in the units of a game | points |
| **Performance** | The score of one session on the common scale from 0 to 1000 | normalized score |
| **Payout** | Beads for the result of one paid session | win |
| **Settlement** | The one transaction that closes a paid session with its result and everything it is worth | |
| **Refund** | The one transaction that closes a paid session after a confirmed technical failure and returns its spend | |
| **Season** | One calendar month in UTC | |
| **Booster** | A temporary multiplier for the XP or the stitches of sessions | |
| **Reward bundle** | Beads, stitches, boosters and items that are granted together. Never contains XP | |
| **Tournament score** | Sum of the performance of all valid attempts | |
| **Definition** | A record made in the CMS that the Platform API accepted, such as a tournament or an achievement | config |

## Parts

| Part | Where | Decides about | Never |
|---|---|---|---|
| Web | `apps/web`, `knit-arcade.win` | Rendering, hosting frames, forwarding requests of the browser | Business rules, access to stores |
| Platform API | `apps/api`, one modular monolith | Everything of value, accounts, definitions in force | Importing a game, rendering |
| Game Server | `apps/game-server`, `play.knit-arcade.win` | Rules and results of games | What a result is worth, who the player is, access to stores |
| Game client | `games/<id>`, own origin | Input and presentation | Results |
| Game module | `games/<id>/server`, runs in the Game Server | The rules of one game | Network, time and randomness other than those passed to it |
| CMS | `apps/cms`, Payload, `cms.knit-arcade.win` | Drafts, editorial work, roles of administrators | Changing balances or player data by itself |

Requests between processes have one direction each:

```mermaid
flowchart LR
  game[Game client] <-->|game protocol, postMessage| page[Page of the platform]
  page -->|same origin| web[Web]
  web -->|HTTP| api[Platform API]
  page <-->|play protocol, WebSocket| gs[Game Server]
  gs -->|results, leases| api
  cms[CMS] -->|commands, publications, queries| api
  api --> pg[(PostgreSQL<br/>schema platform)]
  api --> vk[(Valkey)]
  cms --> pgc[(PostgreSQL<br/>schema cms)]
  cms --> s3[(RustFS)]
```

The Platform API calls neither the Game Server nor the CMS. It gives the browser a signed ticket, and both others call it.

## Identifiers

| Identifier | Form | Created by |
|---|---|---|
| Account, game session, ledger transaction, event | UUID version 7 | Platform API |
| Game | Lower-case slug such as `meteor-rush` | Catalog. Never changes |
| Definition and content, also a tournament | The UUID of the document in the CMS, with an increasing integer `version` | CMS |
| Season | `YYYY-MM` in UTC | Derived |
| Day | `YYYY-MM-DD` in UTC | Derived |
| Operation of a browser | Header `Idempotency-Key`, UUID | Browser, once for each intent, kept for its retries |
| Operation inside the platform | Text key such as `session:<id>:payout` | The module that owns the operation |
| Request | `x-request-id` | Platform API, as today |

An account identifier never leaves the platform in a public response. Public profiles use the nickname.

## Units

- Beads, stitches, XP, scores and performance are integers. There are no fractions anywhere, also not in between.
- Factors are integers in permille. `1500` means 1.5. Multiply everything first, divide once, and round down (floor).
- Durations in contracts are integers in seconds, and in the play protocol in milliseconds. The name ends with the unit.
- Instants are RFC 3339 in UTC with milliseconds.

## Time

- The clock of the Platform API decides. Instants from browsers are never used, and those of the Game Server are only recorded.
- Every function gets its clock as an argument. Tests set it.
- Day, ISO week and season start at 00:00:00.000 UTC. An interval includes its start and excludes its end.
- **A session belongs to the instant of its charge** (`chargedAt`). Season, day, booster and tournament of a session all follow from it,
  however late it is settled.
- Other events carry `occurredAt`. A consequence belongs to the season and the day of its cause, not of its processing. A tournament
  that ends at 00:00 belongs to the season before, so the `occurredAt` of its consequences is the last millisecond before its end.
- A game session normally ends at most 900 seconds after its charge, and later only after an interruption of the platform. Closings of seasons and
  tournaments ask `hasOpenSessions` and never rely on the time.

## Who owns which data

| Data | Source of truth | Feature | Copies |
|---|---|---|---|
| Accounts, credentials, sign-in sessions, blocks | PostgreSQL `platform` | 003 | none |
| Public profile, equipped cosmetics, statistics per game | `platform` | 004 | none |
| Games offered to players | `platform`, after acceptance | 005 | Drafts in the CMS |
| Running state of a game | Memory of the Game Server | 022 | none. Lost with the process, then refunded |
| Paid sessions and their results | `platform` | 007 | none |
| Balances and ledger of both currencies | `platform` | 008 | none |
| XP, levels | `platform` | 011 | Rankings in Valkey |
| Seasons and multipliers | `platform` | 026 | none |
| Reward bundles granted, boosters | `platform` | 014 | none |
| Items owned | `platform` | 015 | none |
| Saved documents of games | `platform` | 017 | none |
| Tournaments, entries, results | `platform` | 021 | Standings in Valkey |
| Banners, pages, texts, media | CMS (`cms`, RustFS) | 024 | Published copy in `platform` |
| Switches and global settings in force | `platform` | 023 | Drafts in the CMS |
| Administrators, roles, audit of the CMS | `cms` | 023 | Audit of commands in `platform` |

A module reads another one through the functions it exports, never through its tables.

## Transactions

[Data, Transactions and Recovery](../architecture/data.md) applies. In addition:

- **Lock order**: account, game session, tournament, tournament entry, wallet (by account identifier), season progress, everything else.
  A transaction that skips one never returns to it. A function that may post value, such as `awardXp` or `grantBundle`, therefore locks the
  account and then the wallet first. A consumer of events that grants something locks the account with `lockAccount` before its own rows.
  The clock is read after the account is locked, so instants of one account never run backwards. A participant of a settlement runs after the wallet is locked, so it only takes locks that
  come later, and otherwise adds rows.
- **Participants**: some effects must be committed together with their cause. The owner of the cause defines an interface, and the
  composition root passes the participants in a fixed order. The owner never imports them.
- **Outbox**: every other effect follows from an event that is written in the transaction of its cause. Each consumer records the event
  together with its effect, so a repeated delivery changes nothing.
- Every effect with a value has an operation key with a unique constraint, also when it follows from an event.

| Interface | Defined by | Called when | Participants, in this order |
|---|---|---|---|
| `AccountParticipant` | 003 | Account created, deleted, exported. Before a deletion, each participant may refuse it with a code such as `open_game_session` | wallet, profile, then every module with data of a player |
| `SessionStartGuard` | 007 | Paid session is about to be charged for a tournament | tournaments. `hold` runs before the global lock for starts, holds the tournament in its state, and refuses without an entry or for another game. `check` runs after it without a lock, and compares the window with the instant of the charge |
| `SettlementParticipant` | 007 | Paid session settled | loyalty, progression, tournaments. The payout itself belongs to 007 and is posted before |
| `ClosingCondition` | 026 | Before a season is closed. Each answers whether something is still open. The order is binding: events come last, because a session and a tournament write their events with their last change | game sessions, tournaments, events |
| `SeasonStandings`, `LevelTracks` | 026 | Levels and XP of a finished season, and the tracks a definition may name | progression |

Loyalty and XP are only granted at the settlement. A refund therefore never has to take anything back.

## Functions between modules

These are the only entrances. `tx` is the open transaction of the caller. A function that returns a name or a title returns it in every
language that exists. The endpoint that answers the browser picks one.

| Function | Owner | Effect |
|---|---|---|
| `requireActiveAccount(tx, accountId)` | 003 | Locks the account, fails if it is blocked or deleted. Returns the instant of the registration |
| `blockedAccounts(tx, instant)` | 003 | Identifiers of all accounts that are blocked at this instant |
| `lockAccount(tx, accountId)` | 003 | Locks the account whatever its state, and returns `active`, `blocked` or `closed` (deleted). For settlements and refunds, which also happen for a blocked account |
| `publicAccounts(tx, { accountIds } or { nickname })` | 003 | Nickname and month of registration of up to 100 accounts that may be shown now. Blocked and deleted ones are missing |
| `requirePartOpen(tx, part)` | 023 | Fails with `part_closed` if an administrator switched the part off. Parts: `registration`, `paid_sessions`, `tournament_entries`, `shop`, `exchange` |
| `siteSettings(tx)` | 023 | Contact address, notice and default picture for shared links in force |
| `settledSessionCount(tx, accountId)` | 007 | Number of settled paid sessions ever |
| `hasOpenSessions(tx, { chargedBefore?, tournamentId?, accountId? })` | 007 | Yes while a paid session that matches is neither settled nor refunded. With `chargedBefore` it waits for starts that are being committed, and has to be the first lock of its transaction |
| `publish(tx, { name, version, occurredAt, accountId, payload })` | 007 | Stores an event and its deliveries in the transaction of its cause |
| `hasPendingEvents(tx, { occurredBefore })` | 007 | Yes while a delivery of an event with an earlier cause is open. For 012, 013 and 026 |
| `storedAt(tx, eventId)` | 007 | When the module that caused an event committed it. For a consumer that has to know the instant of a settlement and not only of its cause |
| `settledSessionAt(tx, accountId, chargedAt)` | 007 | Identifier of the settled session of an account with this charge, which every event that follows from it has as `occurredAt`. For news after a session |
| `post(tx, { key, kind, reference, postings })` | 008 | One balanced ledger transaction for at most one player, never with an amount of 0. Repeating the key returns the first result |
| `balances(tx, accountId)` | 008 | Beads and stitches |
| `lockWallets(tx, accountIds)` | 008 | Locks the wallets in ascending order. For every operation that decides before it posts |
| `grantEmailBonus(tx, accountId)` | 008 | The bonus for a confirmed address, once for each account |
| `awardXp(tx, { accountId, source, sourceId, baseXp, occurredAt })` | 011 | XP, and the rewards of all levels reached by it. Only a session is boosted |
| `seasonOf(instant)`, `loyaltyMultiplier(tx, accountId, seasonId)` | 026 | Season, and `{ permille, final, level }`. The level is null without a result. While the result is not final, it holds a shared lock on the row of the season until the transaction ends |
| `seasonState(tx, seasonId, now)`, `isFinalized(tx, seasonId)` | 026 | Where a season stands |
| `seasonResults(tx, { seasonId, upToPlace?, accountId? })` | 026 | Final results of a season |
| `levelTrackInUse(tx, trackId, now)`, `multiplierOfLevel(level)` | 026 | Whether a track is fixed. The multiplier that a level gives, a pure function |
| `definitionOf(tx, seasonId)` | 026 | Name, texts and theme of a season, with defaults |
| `runningSeason(tx, instant)` | 026 | Identifier, name, theme and end of the running season |
| `openSeasons(tx, now)`, `lastPlace(tx, seasonId)` | 026 | Identifiers of all seasons that have begun and are not final. The last place with a result, for the gaps of a final ranking |
| `seasonOrder` | 016 | A pure function: the order of the season ranking. 026 uses it for the final places |
| `effectiveBooster(tx, accountId, kind, instant)` | 014 | Permille, `1000` without a booster |
| `hasOpenTournaments(tx, { endedUntil })` | 021 | Yes while a tournament that ended up to this instant is neither finalized nor cancelled |
| `openTournaments(tx, tournamentIds)` | 021 | Which of these tournaments are scheduled or running |
| `tournamentNames(tx, tournamentIds)` | 021 | Names of tournaments, also ended ones |
| `grantBundle(tx, { accountId, source, sourceKey, bundle, occurredAt })` | 014 | Everything in the bundle, once for each source key |
| `grantItem(tx, { accountId, itemId, source, sourceKey })` | 015 | The item, or its compensation if it is owned. The caller already holds the account and the wallet |
| `ownsItem(tx, accountId, itemId)` | 015 | Yes or no |
| `settledSessions(tx, { accountId?, seasonId?, chargedFrom?, chargedBefore?, after })` | 007 | Settled paid sessions in pages, ordered by the charge and the identifier, to rebuild projections and to measure habits. Row: `SettledSession` in the data model of 007 |
| `publicPlayers(tx, accountIds, locale)` | 004 | Nickname, avatar and frame of up to 100 players that may be shown |
| `levelOf(tx, accountId, seasonId)` | 011 | Level in this season, 1 without XP |
| `seasonXp(tx, { seasonId, accountIds?, offset?, limit?, exclude? })`, `seasonXpPlace(tx, { seasonId, accountId, exclude? })` | 011 | XP with the instant it was reached, in the order of the season ranking, and one place. For 016 and the closing of 026 |
| `highestTiers(tx, accountId)` | 012 | Unlocked achievements with title and highest tier |
| `ownedItems(tx, accountId)`, `itemsById(tx, itemIds)` | 015 | Owned items with the starter set. Type, name, picture and origin of accepted items, also withdrawn ones |
| `hasGame(tx, gameId)` | 005 | Whether the catalog ever accepted this game |
| `gameTitles(tx, gameIds)` | 005 | Title, state, capabilities, and whether the game is offered |
| `requirePlayableGame(tx, gameId)` | 005 | The accepted definition with its version and the limits `maxScore` and `minDurationSeconds`. Answers `not_playable` if the game is not published or its origin is not trusted. Holds that state until the transaction ends |
| `publishedGames(tx)` | 005 | Identifiers, titles and categories of all published games |
| `gameVersion(tx, gameId, version)` | 005 | Manifest, rules and result limits of an accepted version, also of a withdrawn game. Nothing if its origin is not trusted any more |
| `levelForXp(xp)`, `XP_AMOUNTS` | 011 | Pure: the level for an amount of XP, and the fixed amounts for quests, achievements, active days and tournaments. For 012, 013 and 016 |
| `ITEM_PRICES`, `DEFAULT_ITEMS` | 015 | Constants: the price of each class, for 010, and the starter set, for 004 |
| `createPreview(tx, { kind, id, version, document, actor })` | 024 | A preview of a draft with its token. Part of `DefinitionKind` for the kinds with a preview |
| `applyDefinition(tx, { kind, id, version, document, actor })` | the module of the kind | Accepts or refuses a definition from the CMS |
| `AdminOperations` | defined by 023, implemented by 003, 007, 008 and 021 | [Commands and queries](../../specs/023-content-management/contracts/admin-api.md) of administrators, such as `sessionsForAdmin` of 007 |

## Events

Written to the outbox by the transaction that caused them. `occurredAt` is the instant of the cause: for both events of a game session it is
the charge. Envelope: `id`, `name`, `version`, `occurredAt`, `accountId` or null, `payload`.
The [contract](../../specs/007-game-sessions/contracts/domain-events.md) belongs to 007.

| Event | Producer | Consumers |
|---|---|---|
| `game_session.settled` | 007 | 004 statistics, 012, 013, 016 ranking of a game |
| `game_session.refunded` | 007 | none that grants anything. Audit and metrics |
| `xp.awarded` | 011 | 016 |
| `level.reached` | 011 | 012 |
| `tournament.finalized` | 021 | 004 history, 009 stitches for entries, 011 XP, 012 |
| `season.finalized` | 026 | 016, 009 top-up |
| `account.closed` | 003 | 016 |

## Definitions from the CMS

An administrator edits a draft in the CMS. Publishing sends the document with its version to the Platform API, whose module checks and stores
it. The answer, accepted or refused with reasons, is shown at the document. Players only ever see what the Platform API accepted. A lower or
equal version with other content is refused, and an equal one with the same content is answered as before. The CMS may be down without any effect on
players. Coefficients of the [economy](economy.md) are code and no definition.

| Kind | Owner |
|---|---|
| `game`, `game-category` | 005 |
| `level-track` | 011 |
| `achievement` | 012 |
| `quest-template` | 013 |
| `calendar` | 014 |
| `item` | 015 |
| `tournament` | 021 |
| `settings` | 023 |
| `banner`, `promotion`, `page` | 024 |
| `season` | 026 |

# Decisions of the Owner and of the Design

The first table has what the owner decided, and where it became a requirement. The second one has what the design chose within the freedom that the owner delegated.
**A choice of the design is no statement of the owner.** The owner can change each of them, and the last column says what follows from it.

## Decisions of the owner

| # | Decision | Owner feature | Used by | Result that can be checked |
|---|---|---|---|---|
| D01 | Registration with an email address and a password only. The nickname is generated and unique | 003 | 004 | An account exists after two inputs, with a nickname nobody else has |
| D02 | Confirming the address is voluntary and has a bonus | 003 | 008 | The bonus is in the ledger once, however often the link is opened |
| D03 | Recovery, change of password and address, export, deletion | 003 | all with data of players | Each works alone, and after the deletion no personal data is left |
| D04 | Avatars, frames and backgrounds from a collection | 004 | 015 | An item that is not owned cannot be equipped |
| D05 | Public profile with statistics for each game and the history of tournaments | 004 | 007, 021 | A guest sees exactly the public fields |
| D06 | Mobile first, bottom navigation, sidebar and header on the desktop, light and dark theme, mascot, small animations, parallax | 025 | 024, 005 | Every page works at 320 pixels, without a mouse, and with reduced motion |
| D07 | English only, prepared for more languages | 025 | 006, 024 | No visible text is outside of the catalogs. A missing translation falls back |
| D08 | The start page is a lobby with banners and the catalog. The structure is fixed, the content is edited. No page builder | 024 | 005, 023 | A published banner appears without a release |
| D09 | The page of a game has the game, a description, a ranking and achievements | 005 | 012, 016 | All four are there, also for a guest |
| D10 | Games are own builds on own origins in sandboxed frames, with a versioned protocol | 006 | 018, 019, 020 | A game is released without the platform |
| D11 | Saving, lifecycle, quests and achievements, buying an attempt, language, theme and sound through the SDK | 006 | 007, 012, 013, 017 | The three games together use every function |
| D12 | One separate Game Server in TypeScript with a module for each game. The rules run on the server. The Platform API stays a modular monolith and never imports a game | 022 | 018, 019, 020 | A changed client cannot change a result |
| D13 | Each game runs alone in demo mode with its own Game Server | 022 | 018, 019, 020 | A game is playable while the platform is off |
| D14 | Guests play the same game without rewards, progress and rankings | 007 | 022, 005 | No row about a demo session exists in the platform |
| D15 | The player chooses the stake. The payout is proportional to stake and result. Continues and extra attempts are bought | 007 | 006, 008 | E03 to E05 of the [economy](economy.md) |
| D16 | The Game Server decides the result, the Platform API its value | 007 | 022 | A message of a game never pays anything |
| D17 | A confirmed technical failure is refunded automatically | 007 | 008, 022 | After the Game Server is killed, the balance is as before |
| D18 | Saved games are separated by player and game | 017 | 006 | Restoring one changes no result and pays nothing |
| D19 | Three games: arcade with Phaser, memory puzzle with the DOM, small roguelike with PixiJS | 018, 019, 020 | 005, 021 | Each is playable with mouse, keyboard and touch |
| D20 | One wallet with a starting balance, a daily free refill, and an append-only ledger | 008 | all that move value | The sum of the ledger is the balance, always |
| D21 | Points for spend and regular activity, with a multiplier from the level of the season before | 009 | 026, 008 | E07 to E10 |
| D22 | One-way exchange of points into currency | 010 | 008 | Both balances change together or not at all |
| D23 | XP for sessions in proportion to spend, tournaments, achievements, quests, activity. Levels grant items, currency and bonuses | 011 | 026, 016 | E13 to E18 |
| D24 | Seasons of a calendar month. Level, XP and ranking start again, everything else stays | 026 | 009, 011, 016 | After the first of a month only these three are reset |
| D25 | Achievements for the platform, in tiers, for seasons and for a limited time | 012 | 011, 014 | Each tier is granted once |
| D26 | Personal daily quests, one replacement a day | 013 | 011, 014 | The choice can be explained from the last 14 days |
| D27 | A calendar with a different reward for each day. A missed day can be bought back with points | 014 | 008 | 31 different rewards |
| D28 | Rewards of calendar, quests and achievements are points and temporary boosters | 014 | 012, 013 | No bundle of these contains beads |
| D29 | Cosmetics are only sold for points | 015 | 004, 011 | No price in beads exists |
| D30 | Global ranking by XP of the season | 016 | 026 | It can be rebuilt from PostgreSQL |
| D31 | Daily and weekly tournaments for one game, and tournaments for several. One entry, every attempt paid, no limit of attempts, sum of all, scale 0 to 1000, 50/30/20 | 021 | 007, 008, 011 | E25 to E27 and the [example](economy.md#tournament-example) |
| D32 | Payload CMS 4 for content and administration, without an editor for the coefficients of the economy | 023 | 005, 012, 013, 014, 015, 021, 024, 026 | Everything in the list of the brief can be done there |
| D33 | Configurable roles, audit, drafts, scheduled publication, history of transactions and sessions | 023 | 003, 007, 008 | Every action names a person |
| D34 | Different content for guests and players, for phones and desktops, by level and time | 024 | 023 | Nobody gets the page of somebody else from a cache |
| D35 | 100 people playing at the same time on one server | 028 | 007, 022 | A load test with active sessions |
| D36 | Budgets for Core Web Vitals and Lighthouse, search engines, accessibility | 028, 024 | 025, 005 | Numbers for each type of page |
| D37 | Property-based tests for the economy, load tests, Playwright with Chromium on desktop and phone | 028 | all | Each layer has its report |
| D38 | No real money, no payments, only original games and assets, no Specknit marketing in the product | Constitution | all | |

## Choices of the design

| # | Choice | Why | Affects | If the owner decides otherwise |
|---|---|---|---|---|
| C01 | The currency is called beads, the points stitches | Fits the knitted world, and neither sounds like money | all texts | Only the texts change |
| C02 | One game session is one attempt with one result. An extra attempt is a new session in the same frame | One unit for price, result, XP and tournaments | 006, 007, 021 | A level above the session would be needed |
| C03 | The game talks to the Game Server through the page of the platform, not directly | No ticket ever reaches a game, and the constitution stays as strict as it is. See ADR-0027 | 006, 022 | A direct connection saves a hop and needs a ticket in the game |
| C04 | The Platform API calls nobody. Game Server and CMS call it | No distributed transaction, and each part may be down | 007, 022, 023 | |
| C05 | One open paid session for each account | Prevents double spending of attention and beads, makes the end of a season simple | 007, 021 | The closing of seasons has to change |
| C06 | A lost connection is no technical failure. The game waits 60 seconds and is then settled with its score | Otherwise a bad game could be undone by pulling the plug | 007, 022 | |
| C07 | Both currencies are in one double-entry ledger | One set of invariants for all value | 008, 009, 010 | |
| C08 | Stitches and XP are granted by the settlement only | A refund never has to take something back | 007, 009, 011 | |
| C09 | Boosters start when they are granted | No second inventory | 014 | |
| C10 | A level that is reached again in a later season pays again. Items that are owned become 500 stitches | Levels start again each month | 011, 015 | |
| C11 | Every attempt is converted to 0 to 1000 by a fixed formula of its game and then added, also in tournaments with one game | Results do not depend on others and never fall | 018 to 021 | Converting the sum of a game would weigh games equally, but every place could change until the end |
| C12 | Equal tournament scores: fewer attempts, then the earlier last attempt, then the earlier entry | Always a clear order, no shared prizes | 021 | |
| C13 | Fewer than three participants with a valid attempt: cancelled, entries returned | The prizes are for three places | 021 | |
| C14 | The ranking on the page of a game is the best score of the season in this game | The global one measures XP, this one skill | 005, 016 | |
| C15 | Own accounts with the functions of Node.js instead of a library | The account and its starting balance need one transaction. See ADR-0031 | 003 | |
| C16 | The Platform API keeps a copy of everything that is published | Players do not notice when the CMS is down | 023, 024 | |
| C17 | Administrators choose rewards of achievements and calendars from a closed list | It follows from D32, and the economy stays calculable | 012, 013, 014, 023 | |
| C18 | Nicknames cannot be changed | The owner asked for a generated one, and changing needs moderation | 003 | A new requirement |
| C19 | An account is deleted at once and cannot be restored | Simple and clear | 003 | A waiting period |
| C20 | All days, weeks and seasons in UTC | One boundary for everybody, no days with 23 hours | 026 | |
| C21 | A tournament has 1 to 3 games and a window of 1 hour to 14 days. The first entry needs five settled sessions | Covers daily, weekly and multi-game tournaments. New accounts cannot carry their starting balance to somebody else | 021 | Other limits in one requirement |
| C22 | A blocked or deleted participant gets no place, and the entry stays in the pool | Others do not lose a part of the prizes | 021 | |
| C23 | The refill needs a balance below 10 and no open paid session, and fills up to 500. The owner raised it from 100 after the first simulation | It is a way back into the game, no income | 008 | |
| C24 | Three quests a day from the medians of 14 days, and a fixed trio below five sessions | Can be explained and reproduced | 013 | |
| C25 | There are no quests for a season. Its goals are the seasonal achievements | One system for each kind of goal | 012, 013 | A kind of quest with a season as its period |
| C26 | Stitches before the closing of the last season are provisional, and the difference is added later | Nobody waits, and nobody loses | 009, 026 | |
| C27 | Demo: 5 at the same time for each network address, 30 in total, no continue | Guests cannot take the capacity of players | 022 | |
| C28 | Five roles to start with, 19 permissions and five switches | The smallest set that separates editing, support and operation | 023 | Roles are configurable without a release |
| C29 | The mascot is called Purl. Preferences belong to the browser and not to the account | Guests have them too, and no page waits for them | 025 | A table and a synchronization |
| C30 | Payload runs with its adapter for TanStack Start. A beta is used for development only until the owner accepts it | No second framework. See ADR-0029 | 023 | Next.js as a second framework |
| C31 | Each module of a game runs in a child process | A thread could not always be stopped. See ADR-0026 | 022 | |
| C32 | Names of files and packages, limits and all numbers of the [economy](economy.md) | See there | | |

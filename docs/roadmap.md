# Roadmap

001, 002, 009, 014, 015, 016, 025 and 027 are built. An entry **in progress** names in its specification what is missing. One that is **designed** has a specification, a plan and tasks, and no code. The number is a name and no order. The order of the work, with
everything that blocks it, is in the [implementation graph](design/implementation-graph.md).

| Feature | Subject | Builds on | State |
|---|---|---|---|
| [001-engineering-foundation](../specs/001-engineering-foundation/spec.md) | Repository, applications without business features, connection of games, verification | | built |
| [002-production-infrastructure](../specs/002-production-infrastructure/spec.md) | Server, releases, backups, error tracking | 001 | built |
| [003-player-identity](../specs/003-player-identity/spec.md) | Sign up, sign in, recovery, confirmation, export, deletion | 001 | designed |
| [004-player-profile](../specs/004-player-profile/spec.md) | Public profile, cosmetics in use, statistics | 003, 007, 015 | in progress |
| [005-game-catalog](../specs/005-game-catalog/spec.md) | Published games, page of a game. Replaces the file with manifests | 001, 025 | in progress |
| [006-game-integration](../specs/006-game-integration/spec.md) | Functions of the protocol, SDK and host for playing, saving, purchases, progress | 005, 022 | designed |
| [007-game-sessions](../specs/007-game-sessions/spec.md) | Paid sessions from the charge to the settlement or refund | 003, 005, 008, 022 | designed |
| [008-wallet](../specs/008-wallet/spec.md) | Ledger and balances of both currencies, daily refill | 003 | designed |
| [009-loyalty](../specs/009-loyalty/spec.md) | Stitches for spend and activity | 007, 008, 026 | built |
| [010-currency-exchange](../specs/010-currency-exchange/spec.md) | From stitches to beads | 008 | built |
| [011-progression](../specs/011-progression/spec.md) | XP and levels | 007, 014, 026 | in progress |
| [012-achievements](../specs/012-achievements/spec.md) | Tiered, seasonal and time-limited achievements | 007, 011, 014 | designed |
| [013-daily-quests](../specs/013-daily-quests/spec.md) | Personal quests | 007, 011, 014 | designed |
| [014-daily-rewards](../specs/014-daily-rewards/spec.md) | Calendar, reward bundles, boosters | 008, 015 | built |
| [015-shop](../specs/015-shop/spec.md) | Items, purchases, inventory | 003, 008 | built |
| [016-leaderboards](../specs/016-leaderboards/spec.md) | Season ranking and ranking of each game | 007, 011, 026 | built |
| [017-game-storage](../specs/017-game-storage/spec.md) | Saved games, separated by game and player | 003, 006 | built |
| [018-meteor-rush](../specs/018-meteor-rush/spec.md) | Arcade game with Phaser | 006, 022 | in progress |
| [019-memory-grid](../specs/019-memory-grid/spec.md) | Puzzle with vanilla TypeScript | 006, 022 | in progress |
| [020-dungeon-run](../specs/020-dungeon-run/spec.md) | Roguelike with PixiJS | 006, 017, 022 | in progress |
| [021-tournaments](../specs/021-tournaments/spec.md) | Daily, weekly and multi-game tournaments | 003, 005, 007, 008 | designed |
| [022-game-server](../specs/022-game-server/spec.md) | Rules of all games in one process, standalone demo | 001 | designed |
| [023-content-management](../specs/023-content-management/spec.md) | Payload CMS, roles, audit, commands | 001 | in progress |
| [024-lobby-content](../specs/024-lobby-content/spec.md) | Lobby, banners, targeting, pages, search engines | 005, 023, 025 | in implementation |
| [025-app-shell](../specs/025-app-shell/spec.md) | Design system, navigation, themes, localization | 001 | built |
| [026-seasons](../specs/026-seasons/spec.md) | Monthly seasons and their closing | 007, 011, 016, 021 for the closing | in progress |
| [027-fast-verification](../specs/027-fast-verification/spec.md) | Complete verification of a pull request in 3 minutes | 001, 002 | built |
| [028-platform-quality](../specs/028-platform-quality/spec.md) | Capacity, budgets for pages, simulation of the economy, layers of tests | all | designed |

**Next**: the owner decides about the [proposed records](design/README.md#what-waits-for-the-owner). The first wave starts after that.

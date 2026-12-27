# Roadmap

Each entry becomes a directory in [`specs/`](../specs/) when its specification is written. Until then it is a plan and nothing more:
no requirement, no code and no placeholder exists for it.

| Feature | Subject | Builds on |
|---|---|---|
| [001-engineering-foundation](../specs/001-engineering-foundation/spec.md) | Repository, applications without business features, connection of games, verification | |
| [002-production-infrastructure](../specs/002-production-infrastructure/spec.md) | Server, releases, backups, error tracking | 001 |
| [027-fast-verification](../specs/027-fast-verification/spec.md) | Full verification of a pull request in 3 minutes | 001, 002 |
| 003-player-identity | Sign up, sign in, sessions | 001 |
| 004-player-profile | Name, avatar, settings | 003 |
| 005-game-catalog | Published games. Replaces the file with manifests | 001 |
| 006-game-integration | Launch from the catalog, further functions of the protocol | 003, 005 |
| 007-game-sessions | Sessions that the server knows, reported results, plausibility | 006 |
| 008-wallet | Append-only ledger, balances, idempotency | 003 |
| 009-loyalty | Points for results of games | 007, 008 |
| 010-currency-exchange | From loyalty points to currency | 008, 009 |
| 011-progression | Experience and levels | 007 |
| 012-achievements | Rules, unlocking, history | 007, 011 |
| 013-daily-quests | Quests and their progress | 007, 008 |
| 014-daily-rewards | Streaks and claims | 008 |
| 015-shop | Items, purchases, inventory | 008 |
| 016-leaderboards | Rankings from results, projections in Valkey | 007 |
| 017-game-storage | Saved games, separated by game and player | 006 |
| 018-meteor-rush | Arcade game with Phaser | 007 |
| 019-memory-grid | Puzzle with vanilla TypeScript | 007 |
| 020-dungeon-run | Roguelike with PixiJS | 007, 017 |

**Next**: 003-player-identity. Almost every other feature needs to know who the player is. Its decisions about sessions and origins
also affect the connection of games.

The columns are hints for planning. The specification of a feature decides about its scope and may change the order.
<!-- Temporary change for a measurement. -->

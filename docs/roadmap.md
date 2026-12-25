# Roadmap

Each entry becomes a directory in [`specs/`](../specs/) when its specification is written. Until then it is a plan and nothing more:
no requirement, no code and no placeholder exists for it.

| Feature | Subject | Builds on |
|---|---|---|
| [001-engineering-foundation](../specs/001-engineering-foundation/spec.md) | Repository, applications without business features, connection of games, verification | |
| 002-player-identity | Sign up, sign in, sessions | 001 |
| 003-player-profile | Name, avatar, settings | 002 |
| 004-game-catalog | Published games. Replaces the file with manifests | 001 |
| 005-game-integration | Launch from the catalog, further functions of the protocol | 002, 004 |
| 006-game-sessions | Sessions that the server knows, reported results, plausibility | 005 |
| 007-wallet | Append-only ledger, balances, idempotency | 002 |
| 008-loyalty | Points for results of games | 006, 007 |
| 009-currency-exchange | From loyalty points to currency | 007, 008 |
| 010-progression | Experience and levels | 006 |
| 011-achievements | Rules, unlocking, history | 006, 010 |
| 012-daily-quests | Quests and their progress | 006, 007 |
| 013-daily-rewards | Streaks and claims | 007 |
| 014-shop | Items, purchases, inventory | 007 |
| 015-leaderboards | Rankings from results, projections in Valkey | 006 |
| 016-game-storage | Saved games, separated by game and player | 005 |
| 017-meteor-rush | Arcade game with Phaser | 006 |
| 018-memory-grid | Puzzle with vanilla TypeScript | 006 |
| 019-dungeon-run | Roguelike with PixiJS | 006, 016 |

**Next**: 002-player-identity. Almost every other feature needs to know who the player is. Its decisions about sessions and origins
also affect the connection of games.

The columns are hints for planning. The specification of a feature decides about its scope and may change the order.

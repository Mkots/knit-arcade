# Research: XP and levels of a season with their rewards

Checked on 2026-12-27: the code of the repository, the proposed records, and the version of `fast-check` in the registry of npm (5.0.1). Everything about other
features is taken from their specifications and the [design foundations](../../docs/design/foundations.md), because none of them is built. Nothing was measured.

## Where the XP is stored

- **Decision**: one row for each player and season with the sum, and one row for each award.
- **Why**: the sum is read on every profile and in every ranking, and the awards explain it and make a repetition harmless. Both change in one transaction.
- **Alternatives**: only awards, summed up on each reading, which gets slower during a season. Only the sum, which cannot recognize a repetition.

## Level computed, not stored

- **Decision**: a function of the XP.
- **Why**: two values that must agree can disagree. The function is a lookup in 60 numbers.
- **Alternative**: a column for the level, useful for queries by level. No feature asks for one today. 024 needs the level of one player.

## One lock for each player

- **Decision**: the row of the account, which every operation with value locks first anyway.
- **Why**: rewards of levels depend on the sum before and after. A single conditional update cannot tell which levels were crossed without the value before.
- **Alternatives**: only a lock on the progress. It comes after the wallet in the agreed order, but whether the wallet is needed is known only after the progress was read. The wallet is therefore always locked first.
  `SERIALIZABLE` needs repetitions in every caller.

## XP of tournaments from the event

- **Decision**: consumer of `tournament.finalized` with `accountsOf`, so one delivery and one transaction for each player.
- **Why**: 021 plans for 1000 participants. Holding 1000 accounts in one transaction would stop their settlements for seconds. This is an estimate and was not measured.
- **Alternative**: inside of the finalization, which the design foundations exclude.

## Rewards of levels are granted, not claimed

- **Decision**: at once, with the award.
- **Why**: a claim adds a state, a deadline and a page for no gain. A forgotten claim at the end of a season would be a loss.
- **Alternative**: a claim button, which gives a moment of joy. The notice after a session does this too.

## Properties

- **Decision**: `fast-check` as proposed in ADR-0036, in the integration suite.
- **Why**: order and simultaneous awards are where mistakes hide, and the database is part of the rule.
- **Assumed**: 1000 sequences with up to 30 awards take less than two minutes with one container. If not, raise the parallelism and never lower the number.

## What was read in the designs of other modules

| Module | Agreement | If it changes |
|---|---|---|
| 007 | [Domain events](../007-game-sessions/contracts/domain-events.md) with `accountsOf`, and `effects` in the [result of a session](../007-game-sessions/contracts/http-api.md) | `tournament-awards.ts` or `settlement.ts` changes |
| 008 | `lockWallets` in the [ledger contract](../008-wallet/contracts/ledger.md) | Step 2 of the entrance changes |
| 014 | Answer of `grantBundle` in the [reward functions](../014-daily-rewards/contracts/reward-functions.md) | The page cannot name the compensation |
| 015 | Twelve items with the origin `level` in the [data model](../015-shop/data-model.md) | The default track needs others |
| 026 | `isFinalized`, `definitionOf`, `levelTrackInUse` and the two interfaces in the [plan](../026-seasons/plan.md) | FR-014 to FR-016 wait |

`itemsById` of 015 also tells the origin of an item, which the check of a track needs.

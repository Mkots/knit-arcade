# Moved Checks: Fast Verification

**Feature**: [spec.md](./spec.md) | **Measured**: 2026-12-28, in [this run](https://github.com/Mkots/knit-arcade/actions/runs/52337047801), in seconds of one runner

What no longer runs automatically, and what protects each requirement instead. Only the owner starts the rest, with the workflow [Nightly](../../.github/workflows/nightly.yml). A test
compares this list with the tests (`req:fast-verification/fr-014#1`).

A check moved if it takes long and repeats what a faster one proves, or if its value is in the number of samples. Charging, settlement, refunds, idempotency, rollback, accessibility and at least one
whole game of each kind stayed.

## Economy and progression

The same tests run with fewer generated sequences, and with 5000 in Nightly (`pnpm quality:properties`).

| Test | Before | Now | Seconds before | What stays automatic |
|---|---|---|---|---|
| `tests/integration/src/properties/economy.property.test.ts` | 200 | 40 | 211 | All rules after each step of 40 sequences with up to 50 operations, and the search for a deliberate defect with 200 |
| `tests/integration/src/progression-properties.test.ts` | 1000 | 200 | 106 | The same rule, and the unit tests of the levels |
| `tests/integration/src/shop-properties.test.ts` | 1000 | 200 | 99 | The same rule, and the tests of each purchase |
| `tests/integration/src/game-sessions/sequences.test.ts` | 1000 | 200 | 81 | The same rule, and the tests of each start, end and refund |
| `tests/integration/src/leaderboards-properties.test.ts` | 1000 | 200 | 36 | The same rule, and the tests of rebuilds |

The 10 000 operations on wallets, all rules without a store, and everything that sends one operation 20 times at once are unchanged.

## Load, recovery and infrastructure

| Test, in Nightly | Command | Seconds | What stays automatic |
|---|---|---|---|
| `tests/load/src/campaigns/recovery.test.ts` | `pnpm quality:recovery` | 163 | `tests/load/src/recovery.test.ts` kills the real Game Server and checks refunds, the return of play and the ledger against the real rules. The clock of the platform is set, so it takes 8 seconds. The full load run waits for the real leases as well |
| `tests/load/src/campaigns/charged.test.ts` | `pnpm quality:recovery` | 134 | The second test in the same file, with ten charged stakes |
| `tests/infrastructure/src/campaigns/return-untagged.test.ts` | `pnpm quality:deployments` | 110 | `return-web.test.ts` and `return-api.test.ts` return a failed release to the tag before. Every stack of production has had a tag since v0.1.3, so nobody meets this case any more. It never had a requirement |

## Browser

One device instead of two, where the other one repeats the same input and the same rules. Nightly runs the other one with `pnpm quality:browser`.

| Test | Only in Nightly | Seconds | What stays automatic |
|---|---|---|---|
| `tests/e2e/src/result-time.spec.ts` | 100 sessions, and the settlement after 12 seconds on a phone | 141 | 10 sessions, of which 9 have to be in time, and the settlement on a desktop |
| `tests/e2e/src/play-speed.spec.ts` | A whole minute, and every sample on a phone | 120 | 10 seconds on a desktop with the same limit |
| `tests/e2e/src/lobby.spec.ts` | The backend is down, and a new banner, on a phone | 62 | Both on a desktop |
| `tests/e2e/src/catalog-freshness.spec.ts` | On a phone | 52 | On a desktop. The time belongs to the caches, not to the device |
| `tests/e2e/src/catalog-outage.spec.ts` | The copy of the catalog on a phone | 31 | On a desktop, and the other outages on both |
| `tests/e2e/src/search-engines.spec.ts` | The site map on a phone | 7 | On a desktop. Programs have no device |
| `tests/e2e/src/lobby-separation.spec.ts` | 300 requests on a phone | 6 | On a desktop |
| `tests/e2e-meteor-rush/src/layout.spec.ts` | Sizes of phones on a desktop | 44 | On a phone. The sizes are the same |
| `tests/e2e-meteor-rush/src/paid.spec.ts` | On a phone | 43 | A paid run with a continue and its settlement on a desktop |
| `tests/e2e-meteor-rush/src/assistive.spec.ts` | On a phone | 41 | A whole run without a pointer, and every scan in both themes, on a desktop |
| `tests/e2e-meteor-rush/src/platform.spec.ts` | On a phone | 25 | On a desktop |
| `tests/e2e-meteor-rush/src/standalone.spec.ts` | On a phone | 23 | On a desktop |
| `tests/e2e-meteor-rush/src/offers.spec.ts` | Six refusals on a phone | 21 | The offer on both, and the refusals on a desktop |
| `tests/e2e-meteor-rush/src/complete-run.spec.ts` | The keyboard on a phone | 16 | The keyboard on a desktop, and a finger on a phone |
| `tests/e2e-meteor-rush/src/motion.spec.ts` | On a phone | 14 | On a desktop |
| `tests/e2e-dungeon-run/src/inputs.spec.ts` | Keyboard and mouse on a phone, fingers and texts on a desktop | 97 | A whole run with each input on the device that has it |
| `tests/e2e-dungeon-run/src/alone.spec.ts` | On a phone | 58 | On a desktop |
| `tests/e2e-dungeon-run/src/platform-demo.spec.ts` | On a desktop | 38 | On a phone |

Nightly itself no longer repeats the suites that CI runs. It had needed 62 minutes for them in each night.

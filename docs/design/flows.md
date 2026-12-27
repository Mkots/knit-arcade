# Flows across the Features

Each flow crosses several features. The tables name the requirement that decides each step, so that a change of one shows who else is concerned.
`game-sessions/fr-001, fr-002` means two requirements of the same feature.

The flows were checked by reading, by reviewers who did not write the features. Their findings are corrected in the features that own the rule.
Nothing here was run: the tests, load runs and simulations are tasks of the features.

## 1. Guest and demo

**Outcome**: A guest reads everything that is public and plays each game without a trace in the platform.

| Step | Decided by |
|---|---|
| Lobby opens for a guest | lobby-content/fr-009, fr-011, app-shell/fr-012 |
| Lobby while the API is down | lobby-content/fr-014 |
| Catalog, filter by category | game-catalog/fr-009, fr-010, fr-018 |
| Page of a game: ranking, achievements, tournaments | game-catalog/fr-015, fr-016 |
| Demo on the platform, without a call to the API | game-integration/fr-018, game-server/fr-019, game-integration/fr-021 |
| Demo of each game | game-server/fr-019, meteor-rush/fr-019, memory-grid/fr-013, fr-020, dungeon-run/fr-019 |
| Connection of a demo is lost | memory-grid/fr-020, [protocol](../../specs/022-game-server/contracts/play-protocol.md) |
| Standalone demo without the platform | game-server/fr-019, meteor-rush/fr-019, memory-grid/fr-020 |
| Play link without a choice of stake | game-integration/fr-003, game-catalog/fr-013 |
| Guest opens Rewards | daily-rewards/fr-003, daily-quests/fr-017 |
| Guest opens Profile | player-profile/fr-018 |
| Registration and return, foreign target refused | player-identity/fr-006 |

### A signed-in player through every page

| Step | Decided by |
|---|---|
| Sign-in or sign-out, nothing older is shown | player-identity/fr-021, lobby-content/fr-011 |
| Lobby and games | lobby-content/fr-009, game-catalog/fr-015 |
| Paid play, result and news | game-integration/fr-007, fr-016, achievements/fr-016, daily-quests/fr-018, progression/fr-020, game-integration/fr-021 |
| Tournaments, entry, attempt | tournaments/fr-019, fr-020, game-sessions/fr-012 |
| Rewards | daily-rewards/fr-003, daily-quests/fr-017, achievements/fr-014 |
| Profile and players | player-profile/fr-004, fr-013 |
| Rankings and season | leaderboards/fr-010, fr-015, fr-018, seasons/fr-018, fr-019, fr-021 |
| Shop | shop/fr-004, fr-006 |
| Wallet, loyalty | wallet/fr-012, fr-014, fr-020, loyalty/fr-012, fr-015 |
| Sessions | game-sessions/fr-020, game-catalog/fr-014 |
| Progress | progression/fr-019 |
| Account, settings, editorial pages | player-identity/fr-016, fr-017, app-shell/fr-003, lobby-content/fr-017 |

## 2. Life of an account

**Outcome**: The start grant and the bonus exist once. After the deletion no personal data is left, and the ledger still adds up.

| Step | Decided by |
|---|---|
| Register with two inputs, while registration is switched on | player-identity/fr-001, fr-003, fr-004, fr-005, content-management/fr-018 |
| Account, nickname, wallet, 1000 beads and profile in one transaction | player-identity/fr-002, wallet/fr-008, player-profile/fr-001 |
| Answer lost, same key: same account, new sign-in session, one grant | player-identity/fr-002, fr-020 |
| Sign in, replace the old session | player-identity/fr-006, fr-007, fr-008 |
| Confirm the address, 500 beads once (key `account:<id>:email-bonus`) | player-identity/fr-012, fr-013, wallet/fr-009 |
| Change the address, confirm the new one, no second bonus | player-identity/fr-014, fr-013, wallet/fr-009 |
| Export of all modules as of one moment | player-identity/fr-016, wallet/fr-019, player-profile/fr-016, loyalty/fr-019, progression/fr-018, achievements/fr-018, daily-quests/fr-020, daily-rewards/fr-019, shop/fr-017, leaderboards/fr-017, game-storage/fr-011, seasons/fr-020, game-sessions/fr-021, tournaments/fr-021 |
| Deletion against an open or starting paid session: same account lock | player-identity/fr-017, game-sessions/fr-003, fr-004, fr-021 |
| Deletion closes the wallet with one posting and erases reasons | wallet/fr-017, player-identity/fr-018, content-management/fr-021 |
| Deletion removes the personal data of all modules in the same transaction. Sessions, records of tournaments and transactions stay under the identifier | the requirements of the export, player-identity/fr-018, wallet/fr-017, daily-rewards/fr-020 |
| Deletion while a season closes: shared closing lock, taken last | seasons/fr-020, fr-010 |
| Event for a deleted account: no grant, delivery counts as done | loyalty/fr-006, fr-019, progression/fr-018, achievements/fr-018, daily-quests/fr-020, daily-rewards/fr-020, leaderboards/fr-017 |
| Tournament entry of a deleted player: stays in the pool, or goes to the sink if cancelled | tournaments/fr-013, fr-017, wallet/fr-005 |

## 3. Two tabs spend the last balance, or the answer is lost

**Outcome**: Exactly one of two operations succeeds, and a repetition with the same key returns the first answer.

| Step | Decided by |
|---|---|
| Gateway passes key and `Idempotent-Replay`, never repeats, 503 after 5 s | player-identity/fr-008, [shared rules](contracts.md#shared-rules) |
| Two starts: account lock, key, open session, then stake | game-sessions/fr-001, fr-002, fr-003, wallet/fr-004 |
| Continue: account, session, key, offer, price | game-sessions/fr-010, fr-011 |
| Start refused by a tournament | game-sessions/fr-004, tournaments/fr-006 |
| Refill against a start | wallet/fr-010, fr-011, game-sessions/fr-003 |
| Exchange repeated with the same key, also the next day | currency-exchange/fr-006, fr-014, wallet/fr-007 |
| Exchange with unknown result, dialog opened again | currency-exchange/fr-006, fr-015 |
| Claim or buy-back repeated, also after midnight | daily-rewards/fr-004, fr-008 |
| Purchase repeated, also after the sale ended or the shop closed | shop/fr-007, fr-010, fr-018 |
| Entry from two tabs: one entry, one debit | tournaments/fr-005, fr-020 |
| Crash before the commit: nothing exists, the repetition does it once | wallet/fr-006, fr-007 |

## 4. Paid game with a continue, a failure and a late result

**Outcome**: A session ends exactly once: settled with everything that follows, or refunded with nothing that follows.

### From the stake to its worth

| Step | Decided by |
|---|---|
| Choose a stake in the launch panel | game-catalog/fr-014, fr-006 |
| Open the play page, `play.ready` within 60 s, only then the charge | game-integration/fr-003, fr-004 |
| Start: conditions, limits, stake, one open session | game-sessions/fr-001 to fr-005, wallet/fr-006, tournaments/fr-006 |
| Ticket, `hello`, confirmed start | game-sessions/fr-007, fr-008, game-server/fr-004, fr-005 |
| Commands and states | game-integration/fr-005, fr-006, game-server/fr-007, fr-008, fr-010 |
| Defeat and offer | game-server/fr-013, game-sessions/fr-010, meteor-rush/fr-009, memory-grid/fr-007, dungeon-run/fr-010 |
| Buy and apply a continue | game-integration/fr-010 to fr-012, fr-014, game-sessions/fr-010, fr-011 |
| End and result | game-server/fr-014, fr-015, game-sessions/fr-013, meteor-rush/fr-008, memory-grid/fr-009, dungeon-run/fr-008 |
| Settlement: payout, unused continues | game-sessions/fr-014, fr-015, fr-011, wallet/fr-007 |
| Stitches, XP, levels with bundle and item | loyalty/fr-001, fr-002, fr-005, progression/fr-001, fr-002, fr-009, fr-010, fr-013, daily-rewards/fr-012, shop/fr-009 |
| Tournament score | tournaments/fr-007, fr-008 |
| Event, achievements, quests, ranking of the game | game-sessions/fr-019, achievements/fr-009, daily-quests/fr-013, leaderboards/fr-005, fr-006 |
| Result page and news | game-integration/fr-007, fr-016, game-sessions/fr-020, achievements/fr-016, daily-quests/fr-018 |
| Extra attempt | game-integration/fr-013, game-sessions/fr-012, tournaments/fr-006 |

### Failures

| Step | Decided by |
|---|---|
| Game never ready | game-integration/fr-004 |
| Cancel before the start, or no start in 120 s | game-sessions/fr-009, fr-017 |
| Start confirmed after the page got `unavailable` | game-server/fr-005 |
| Page reloads or another tab takes over | game-integration/fr-008, game-server/fr-012, game-sessions/fr-007 |
| Connection lost for 60 s in total: settled, no refund | game-server/fr-011, game-sessions/fr-016 |
| Player leaves | game-integration/fr-009, game-sessions/fr-016, game-server/fr-014 |
| Module or worker fails | game-server/fr-017, game-sessions/fr-017 |
| Game Server killed or shut down | game-server/fr-016, fr-018, game-sessions/fr-017, sc-001 |
| Platform API down at the end of a game | game-server/fr-015, game-sessions/fr-017 |
| Implausible result: 422, `failure`, refund | game-sessions/fr-013, game-server/fr-015 |
| Late or repeated result | game-sessions/fr-018 |
| Refunded attempt in a tournament | tournaments/fr-007 |
| Tournament finalized or cancelled | tournaments/fr-012, fr-015 to fr-018, loyalty/fr-006, progression/fr-005 |

## 5. The same balance is spent by several features

**Outcome**: Stitches are spent by exchange, shop and calendar, beads by stakes, continues and entries. The lock of the wallet puts them in an order, and nothing is spent twice.

| Step | Decided by |
|---|---|
| Every operation locks the account first, then the wallet | player-identity/fr-019, wallet/fr-004 |
| Stitches, exchange: sum of the day and balance under the wallet lock | currency-exchange/fr-003, fr-004 |
| Stitches, shop: ownership and balance under the wallet lock | shop/fr-006, fr-010 |
| Stitches, buy-back: price posted before the reward | daily-rewards/fr-007, fr-008 |
| Second spender sees the balance left by the first, whole transaction undone | wallet/fr-003, fr-004, fr-006 |
| Beads, entry: account, tournament (shared), entry, wallet | tournaments/fr-004, fr-005 |
| Beads, stake: account, tournament (shared), start lock, session row, wallet | game-sessions/fr-001, fr-005, tournaments/fr-006 |
| Beads, continue against an entry | game-sessions/fr-010, tournaments/fr-005 |
| Finalization or cancelling at the same moment: accounts, tournament, wallets, each ascending | tournaments/fr-015, fr-017 |
| Reward arrives during a purchase | daily-rewards/fr-012, shop/fr-009, fr-010 |

## 6. Change of the month

**Outcome**: Everything counts for the season of its charge. The old season closes when nothing can change it any more.

### One player

| Step | Decided by |
|---|---|
| New season is in force at 00:00:00.000 without a job, also if the platform was down | seasons/fr-001, fr-003 |
| Level, XP and place start again, everything else stays | seasons/fr-004, progression/fr-007, leaderboards/fr-012 |
| Active booster runs on to its own end. A charge in February counts with it | daily-rewards/fr-014, fr-015, seasons/fr-004 |
| Unclaimed 31 January cannot be claimed or bought back any more | daily-rewards/fr-003, fr-005, fr-006 |
| Session charged at 23:59:59.900 and committed after midnight is seen by the closing (start lock) | game-sessions/fr-018, fr-019, seasons/fr-002, fr-005 |
| It is settled in February: multiplier, booster, active day, XP and best score are those of January | game-sessions/fr-015, loyalty/fr-004, fr-005, progression/fr-001, fr-002, fr-007, leaderboards/fr-006 |
| Its quests and achievements complete late, for the day and season of the charge. XP → level → achievement chains stay pending events | daily-quests/fr-016, achievements/fr-005, fr-009, progression/fr-017 |
| Level reached late: track and reward of January, XP booster starts at the grant | progression/fr-010, fr-011, daily-rewards/fr-014 |
| Tournament that ends at 00:00 on the first waits for its attempts. Its cause is the last millisecond of January | tournaments/fr-012, fr-018, seasons/fr-002 |
| Its XP, achievements and stitches for entries follow as one delivery for each account | progression/fr-005, achievements/fr-005, loyalty/fr-006, game-sessions/fr-019 |
| First session of February is granted at 1000 and marked provisional | seasons/fr-013, loyalty/fr-008 |
| Closing asks sessions, then tournaments, then events | seasons/fr-005, fr-006 |
| Results, multipliers and announcement in one commit. January ranking changes from provisional to final | seasons/fr-007, fr-009, leaderboards/fr-012, fr-013 |
| Provisional grants are corrected once for each grant | loyalty/fr-009 |

### Closing against everything that happens at the same time

| Step | Decided by |
|---|---|
| Charge before midnight, uncommitted | seasons/fr-005 |
| Settlement or refund | game-sessions/fr-018, fr-019 |
| Finalization of a tournament | seasons/fr-005, tournaments/fr-015 |
| Award of XP by a consumer | progression/fr-013, fr-014 |
| Quest completed by `GET /v1/quests` instead of the event | daily-quests/fr-013 |
| Provisional grant | seasons/fr-013, loyalty/fr-009 |
| Second closing, or a stop halfway | seasons/fr-009 |
| Consumer that fails for hours | seasons/fr-014, game-sessions/fr-019 |

### Special players and outages

| Step | Decided by |
|---|---|
| Registered at 23:59, no XP: no result, 1000 permille | seasons/fr-012 |
| Registered at 23:59, session charged at 23:59:50: result of level 1, 1000 permille | seasons/fr-007, fr-011 |
| Registered on the last day: only this day can be claimed | daily-rewards/fr-005 |
| Blocked with an open session: settled with everything | game-sessions/fr-015, daily-rewards/fr-012 |
| Blocked at the closing: result without a place, keeps the multiplier | seasons/fr-008, fr-011 |
| Blocked at the end of a tournament: no place or XP, but stitches for the entry | tournaments/fr-013, loyalty/fr-006 |
| Deletion with an open paid session is refused | player-identity/fr-017, game-sessions/fr-021 |
| Deleted before or during the closing: no result in the end | seasons/fr-020 |
| Deleted with an entry in a tournament that is then cancelled | tournaments/fr-016, fr-017 |
| Late event for a deleted account has no effect | progression/fr-018, achievements/fr-018, daily-quests/fr-020, daily-rewards/fr-020, loyalty/fr-019 |
| Down over midnight: pause of 90 s for reports, then settlement or refund, then tournament, then season | game-sessions/fr-017, tournaments/fr-012, seasons/fr-006 |
| Down for more than a month: seasons closed in order | seasons/fr-006 |

## 7. Administration

**Outcome**: Players only see what the Platform API accepted. Every action has a right, a person and an entry in the audit.

### From a draft to the player

| Step | Decided by |
|---|---|
| Sign in, roles, deactivation, last owner | content-management/fr-001 to fr-006 |
| Save, earlier version, two editors | content-management/fr-007, fr-008 |
| Upload a picture, delete it | content-management/fr-019, shop/fr-013, achievements/fr-013 |
| Publish: proof, permission, order of versions, repetition | content-management/fr-009, fr-010, fr-013, fr-014 |
| `game`, `game-category` | game-catalog/fr-001 to fr-008 |
| `level-track`, `season` | progression/fr-015, fr-016, seasons/fr-015 to fr-017 |
| `achievement`, `quest-template` | achievements/fr-010 to fr-013, fr-020, daily-quests/fr-019 |
| `calendar`, `item` | daily-rewards/fr-017, fr-018, shop/fr-012, fr-014, fr-019 |
| `tournament` | tournaments/fr-001 to fr-003 |
| `settings` | content-management/fr-012, lobby-content/fr-021 |
| `banner`, `promotion`, `page`, preview | lobby-content/fr-002, fr-005, fr-006, fr-015, fr-016, fr-020 |
| Take over shipped definitions | content-management/fr-012, shop/fr-012, shop/fr-019 |
| Schedule, cancel, late, missing right | content-management/fr-011 |
| Players: next request. Guests: at most 90 seconds | lobby-content/fr-012, fr-019, game-catalog/fr-007 |
| CMS down, Platform API down | content-management/sc-002, fr-009, lobby-content/fr-014, game-catalog/fr-018 |

### Operation and help for a player

| Step | Decided by |
|---|---|
| Find a player, email address and balances only with their right | content-management/fr-016 |
| Read transactions | content-management/fr-017, wallet/fr-016 |
| Read sessions and their transactions | content-management/fr-017 |
| Block, unblock: sign-out, no spending, open session is settled | content-management/fr-015, player-identity/fr-019, game-sessions/fr-004 |
| Blocked player in tournament, season and lists | tournaments/fr-010, fr-013, seasons/fr-008 |
| Correct a balance: limits, one effect, audit in the same commit | content-management/fr-015, fr-020, wallet/fr-007, fr-015 |
| Cancel a tournament: entries back, open sessions settled | content-management/fr-015, tournaments/fr-016, fr-017 |
| Banner of the cancelled tournament disappears | lobby-content/fr-006 |
| Switch off registration, paid sessions, entries, shop, exchange | content-management/fr-018, player-identity/fr-001, game-sessions/fr-004, tournaments/fr-004, shop/fr-018, currency-exchange/fr-014 |
| Read the audit, by player and by administrator | content-management/fr-020 |
| Player deletes the account: reasons are erased | content-management/fr-021, wallet/fr-017 |

## 8. Loss of Valkey, and events that repeat

**Outcome**: Emptying Valkey loses no value and pays nothing twice. A repeated, late or failing event has its effect once.

### Complete loss of Valkey

| Step | Decided by |
|---|---|
| Sign-in session is read | player-identity/fr-007, sc-004 |
| Limits, store down | player-identity/fr-020 |
| Limits, store emptied | player-identity/fr-020 |
| Balance, payout, refund, tickets | wallet/fr-006, wallet/sc-003, game-sessions/fr-007, fr-018 |
| Season ranking read after the loss, nothing written since | leaderboards/fr-008, fr-009 |
| Season ranking written after the loss, before the first read | leaderboards/fr-008, fr-009 |
| Loss during a rebuild | leaderboards/fr-008, sc-001 |
| API restarts, also after a restore of PostgreSQL | leaderboards/fr-008 |
| Event consumed, crash before Valkey is written | leaderboards/fr-007, fr-008 |
| Ranking of a game | leaderboards/fr-005, fr-008 |
| Live standings of a tournament | tournaments/fr-010, fr-011 |
| Final places and prizes | tournaments/fr-011, fr-015 |
| Closing of a season while Valkey is down | seasons/fr-005, game-sessions/fr-019 |
| Release or rollback while Valkey is down | platform-quality/fr-022 |

### Repeated, late and failing events

| Step | Decided by |
|---|---|
| Event and deliveries commit with the cause | game-sessions/fr-019 |
| `game_session.settled` → 004 | player-profile/fr-009, fr-010 |
| `game_session.settled` → 012 | achievements/fr-005, fr-006, fr-009 |
| `game_session.settled` → 013 | daily-quests/fr-013, fr-016 |
| `game_session.settled` → 016 | leaderboards/fr-006, fr-007 |
| `game_session.refunded` | game-sessions/fr-017, fr-019 |
| `xp.awarded` → 016 | leaderboards/fr-004, fr-007 |
| `level.reached` → 012 | achievements/fr-005, progression/fr-017 |
| `tournament.finalized` → 004, 009, 011, 012 | player-profile/fr-011, loyalty/fr-006, fr-007, progression/fr-005, fr-006, achievements/fr-005 |
| `season.finalized` → 009, 016 | loyalty/fr-009, leaderboards/fr-013 |
| `account.closed` → 016, late events of a deleted account | leaderboards/fr-017, player-identity/fr-017, progression/fr-018, daily-rewards/fr-012 |
| Poisoned event | game-sessions/fr-019, seasons/fr-014 |
| Crash between two steps of finalization or closing | tournaments/fr-015, seasons/fr-009, sc-003 |
| Season closes only after all consequences | seasons/fr-005 |

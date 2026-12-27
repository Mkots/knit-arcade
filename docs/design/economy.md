# Economy Model

The numbers of the virtual economy, why they were chosen, and what follows from them. Each rule is owned by one requirement, named in the
column **Owner**. If this page and the requirement differ, the requirement is right and this page has a defect.

> **All values are hypotheses.** They were checked by hand on this page and with one full simulation, which broke two limits. The
> [proposed corrections](#proposed-corrections) wait for a decision of the owner. The
> [quality specification](../../specs/028-platform-quality/spec.md) owns the limits.

Everything here was chosen by the design and not by the owner, except where a line says "owner".

## Parameters

| # | Parameter | Value | Owner |
|---|---|---|---|
| E01 | Starting balance (owner: exists) | 1000 beads | 008 |
| E02 | Bonus for a confirmed email address (owner: exists, once) | 500 beads | 008, trigger 003 |
| E03 | Stakes to choose from (owner: player chooses) | 10, 20, 50, 100 beads | 007 |
| E04 | Payout | `floor(stake × performance × 3 / 2000)` beads, so at most 1.5 × stake | 007 |
| E05 | Continue | 50 % of the stake, at most 2 for each session | 007 |
| E06 | Daily refill (owner: once a day, up to a minimum) | When the balance is below 10 beads: up to 100 beads | 008 |
| E07 | Stitches for spend, base | 1 for each bead of spend | 009 |
| E08 | Stitches for an active day, base | 50 for the first settled session charged on a day | 009 |
| E09 | Season multiplier (owner: from the level of the season before) | `1000 + 10 × (min(level, 51) − 1)` permille, so 1.0 to 1.5 | 026 |
| E10 | Multiplier in the first season of a player | 1000 permille | 026 |
| E11 | Booster | 1500 permille for 24 hours, for XP or for stitches | 014 |
| E12 | Exchange (owner: one way) | 100 stitches to 5 beads, in multiples of 100, at most 10 000 stitches a day | 010 |
| E13 | XP of a session (owner: proportional to spend) | 1 for each bead of spend | 011 |
| E14 | XP of an active day, of a completed daily quest | 50, 50 | 011 |
| E15 | XP of an achievement tier | bronze 100, silver 250, gold 500 | 011 |
| E16 | XP of a tournament | 100 for each ranked participant, and 1000, 600, 400 for the first three | 011 |
| E17 | XP from level `n` to `n + 1` | `200 + 50 × (n − 1)`. Levels 1 to 60 | 011 |
| E18 | Reward of each level | 50 beads for each level from 2 to 60. Each fifth level also an item and an XP booster | 011 |
| E19 | Daily quests: stitches | easy 60, medium 90, hard 150 | 013 |
| E20 | Achievement tiers: stitches | bronze 100, silver 300, gold 1000 and a loyalty booster | 012 |
| E21 | Calendar, day `d` | `40 + 4 × d` stitches. Days 7, 14, 21 and 28 also a booster, XP and loyalty in turn | 014 |
| E22 | Buying back a missed day (owner: for stitches) | `2 ×` its stitches, plus 200 with a booster | 014 |
| E23 | Prices in the shop (owner: only stitches) | common 1500, rare 5000, epic 15 000 stitches | 015 |
| E24 | Compensation for an item that is owned already | 500 stitches | 015 |
| E25 | Tournament entry | 50, 100 or 200 beads | 021 |
| E26 | Prizes (owner) | 50 %, 30 %, 20 % of all entries. Remainder of the rounding to the first | 021 |
| E27 | Right to enter a tournament | 5 settled paid sessions ever | 021 |

## Order of calculation at a settlement

1. `spend = stake + applied continues`. A continue that was paid and not applied is returned first.
2. `payout = floor(stake × performance × 3 / 2000)`.
3. `stitches = floor(spend × seasonMultiplier × loyaltyBooster / 1 000 000)`.
4. `xp = floor(spend × xpBooster / 1000)`.

Season and boosters are those of the instant of the charge. The season multiplier applies to stitches from spend, active days and tournament
entries. A booster applies to the spend of sessions only. Neither applies to bundles from quests, achievements, the calendar or levels, nor to prizes.

**Example.** Stake 50, one continue of 25, performance 720, season multiplier 1100, loyalty booster 1500, no XP booster:
spend 75, payout `floor(50 × 720 × 3 / 2000) = 54`, stitches `floor(75 × 1100 × 1500 / 1 000 000) = floor(123.75) = 123`, XP 75.
The balance changes by `−50 − 25 + 54 = −21`.

## What a result returns

| Performance | 0 | 250 | 500 | 667 | 800 | 1000 |
|---|---|---|---|---|---|---|
| Payout for a stake of 100 | 0 | 37 | 75 | 100 | 120 | 150 |

A player breaks even at a performance of 667. Games are balanced so that a median player reaches about 500 and returns 75 %. This difference is the sink of the
currency, and the payout of strong players is its largest source.

**Continue.** With both continues the player pays `2 × stake` for at most `1.5 × stake`. A continue pays for itself if it raises the performance by
at least 334, because `0.5 × 2000 / 3 = 333.3`. It is worth most after an early defeat of a strong player.

## A day of an average player

10 sessions with a stake of 20 and performance 500, all three quests, the calendar, no booster, multiplier 1000:

| | Beads | Stitches | XP |
|---|---|---|---|
| Sessions | −200 + 150 = −50 | +200 | +200 |
| Active day | | +50 | +50 |
| Quests | | +300 | +150 |
| Calendar, mean of 30 days | | +102 | |
| Together | −50 | +652 | +400 |

After 30 days: 12 000 XP, which is level 19 (`T(19) = 11 250`, `T(20) = 12 350`), and 18 levels with 900 beads. The balance falls by
`1500 − 900 = 600` beads, which the starting balance covers. The 19 560 stitches buy three rare items and three common ones, or up to 975 beads. Achievements are not included: seasonal and
time-limited ones add at most 8400 stitches and 6 loyalty boosters in a season, and each permanent one at most 1400 stitches once.

`T(n) = 200 × (n − 1) + 25 × (n − 1) × (n − 2)` is the XP needed for level `n`. `T(5) = 1100`, `T(10) = 3600`, `T(30) = 26 100`,
`T(51) = 71 250`, `T(60) = 97 350`.

## Closed loops

**Spend, stitches, exchange, spend.** One bead of spend returns `r` beads as payout and `k` stitches, which are `k / 20` beads. At most,
`k = 1.5 × 1.5 = 2.25`, so the exchange adds at most 11.25 %. An average player with `r = 0.75` stays at 0.8625 and cannot grow. The
loop gains from `r > 0.8875`, a performance of 592, and only while the best multiplier and a booster are active; without them from `r > 0.95`, a performance of 634.
The daily limit of the exchange caps this at 500 beads a day.

**Buying back, reward, buying back.** Day `d` costs at least twice its stitches. For 100 stitches invested at most 50 return, so the chain ends. A
day with a booster costs `2 × (40 + 4d) + 200`, for example 392 stitches for day 14, and returns 96 and a loyalty booster. It pays for itself when more than
`(392 − 96) / 0.5 = 592` beads are spent within 24 hours, and the one of day 28 above 704. That is intended, and limited to two days a month.

**Failure, refund, XP.** A refund returns exactly the spend. Stitches, XP, quests, achievements and tournament scores are only granted by a
settlement, so a refunded session is worth nothing and costs nothing. Provoking failures gains nothing.

**Level, beads, XP.** A level pays 50 beads. A player with the return `r` turns them into `50 / (1 − r)` beads of spend and as much XP: 200 for `r = 0.75`.
Level 1 costs 200 XP and each further one 50 more, so the chain shrinks from the second level on. For `r ≥ 1` only time limits a player, which holds without levels as well.

**Refill.** At most 100 beads a day, and only below 10. With `r = 0.75` this is about 400 beads of spend. Emptying the balance on purpose costs more than the refill gives.

**Exchange, shop and calendar compared.** 1500 stitches are a common item, 75 beads, or 11 missed days of about 70 stitches. The exchange is deliberately the
worst use: it is a way out for a player without beads, not an income.

## Stake, number of attempts and rankings

- **Season ranking** (XP): proportional to spend. Ten sessions with a stake of 10 count as much as one with 100. Players with more beads and more time are ahead, whatever
  their skill. The largest stake of 100 and one open session at a time limit the speed.
- **Tournament**: the stake has no influence on the score. The number of attempts has, because the owner decided that all attempts are added. A player who plays twice as long with the
  same skill has twice the score. The cheapest way to a high score is many sessions with a stake of 10. A session with a poor result still adds, so there is no reason to
  stop early.
- **Ranking of a game**: the best single score in a season. Neither stake nor time adds up here, so it is the ranking for skill.
- **Boosters** change XP and therefore the season ranking, never a tournament or the ranking of a game.

The pages of tournaments and rankings say this in one sentence each, so that nobody finds out by losing.

## Tournament example

Two games, entry 100, four players. Meteor Rush has `performance = floor(score × 1000 / 2400)`, Memory Grid `performance = score`. First every single
attempt is converted, then everything is added.

| Player | Attempts (game, stake, score → performance) | Tournament score | Payouts of the sessions | Place | Prize |
|---|---|---|---|---|---|
| C | Meteor 10: 600 → 250. Meteor 10: 700 → 291. Memory 50: 610 → 610 | 1151 | 3 + 4 + 45 | 1 | 200 |
| B | Meteor 20: 1800 → 750. Memory 10: 300 → 300 | 1050 | 22 + 4 | 2 | 120 |
| A | Meteor 10: 1200 → 500. Memory 100: 520 → 520 | 1020 | 7 + 78 | 3 | 80 |
| D | Meteor 100: 2400 → 1000 | 1000 | 150 | 4 | 0 |

The pool is `4 × 100 = 400`. The stakes, the payouts and the entry are three separate flows: D has the largest payout and no prize. C wins with three modest
attempts, which shows the effect of the number of attempts.

## Proposed corrections

**Proposed, not decided.** The values above stay in force until the owner decides.

The full simulation ran on 2026-12-27 at commit `b94c21c` with 10 000 players, four seasons and ten seeds. The first season only fills the
model, so each measure has 30 values. Two limits broke, and every other one was met. No exploitation paid.

| Broken limit | Result | Cause |
|---|---|---|
| Heavy players can play in at least 95 % of the cases in which they want to | 90.7 to 92.7 %, missed in 30 of 30 | Those with less skill run out of beads, and 100 beads a day are soon spent |
| The supply grows by at most 1000 beads for each active player in a season | 875 to 1051, missed in 9 of 30 | Optimizers are 2 % of the players and cause about 600 of the 975 beads of the mean |

One number is proposed for each. The effect of a number alone comes from a shorter run with the seed that had the largest growth, over the same seasons:

| Number | Today | Proposed | Heavy players can play | Growth of the supply |
|---|---|---|---|---|
| None changed | | | 91 to 92 % | 981 to 1051 |
| E06, daily refill up to | 100 beads | 500 beads | **99.9 %** | 991 to 1052 |
| E12, exchange on a day at most | 10 000 stitches | 5000 stitches | 91 to 92 % | **894 to 963** |

**Both together** met every limit in a full run with all ten seeds: heavy players can play in 99.8 to 100 % of the cases, and the supply grows by 800 to 965
beads. Provoking failures and emptying the balance for the refill still gain nothing. This run used a copy of the simulation with the two numbers changed, so it is a
forecast and no evidence. The evidence is the full simulation after the change.

What stays tight with both:

- Heavy players reach a median level of 52 to 55, and 55 is the limit.
- A payout or a performance that is 20 % higher lets the supply grow by about 2200 to 2400 beads. A better balance of the games matters more than either number.
- Beads of a level or a rate of the exchange that are 20 % higher break the limit of growth by less than 2 %.

Alternatives that were tried with the same seed:

| Refill up to | Exchange at most | Result |
|---|---|---|
| 200 beads | 5000 stitches | Meets every limit with the numbers as they are. With a payout that is 20 % lower, a refill of 200 lets heavy players play in only about 81 % of the cases, and the simulation fails |
| 300 beads | 3000 stitches | The same, with about 91 % for a refill of 300 |
| 500 beads | 3000 stitches | Meets every limit, with a growth of 758 to 821 beads. It takes more from players who save stitches for the exchange than the limit needs |

The lower payout was tried with refills of 200 and 300 beads and the exchange limit of today.

## Known weaknesses

| Weakness | Limit today | Observed by |
|---|---|---|
| Strong players gain up to 50 % for each session without an end | Time, largest stake | Simulation: growth of the supply of beads |
| Several accounts of one person can move beads through the entries of a tournament | Five settled sessions before the first entry, 50 % of the pool for the first | Audit. The simulation reports the share of prizes, but does not model agreements between accounts |
| Beads of rich players buy XP | Largest stake | Simulation: share of XP by balance |
| A program can play instead of a person | Rules run on the server, limits for commands | Not solved. Outside of the scope |

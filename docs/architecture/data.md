# Data, Transactions and Recovery

Principles for every feature that stores something. The foundation only creates the connection, the migrations and an empty schema, so
most of this binds future features. It follows from [ADR-0005](../../.specify/memory/adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md),
[ADR-0006](../../.specify/memory/adr/0006-use-valkey-only-for-ephemeral-data-that-can-be-rebuilt.md) and
[ADR-0009](../../.specify/memory/adr/0009-settle-the-virtual-economy-on-the-server.md).

## Where data lives

| Data | Store | After its loss |
|---|---|---|
| Accounts, sign-in sessions, waiting emails, balances, transactions, rewards, progression, items, achievements, daily quests of the last 35 days | PostgreSQL | Restored from a backup |
| Caches, projections such as leaderboards | Valkey | Rebuilt from PostgreSQL |
| Rate limits, presence, launch tickets | Valkey | Starts again from nothing |
| Published banners, promo tiles and pages | PostgreSQL | Restored from a backup, or sent again by the CMS |
| Drafts for a preview, for 10 minutes | PostgreSQL | The administrator creates another one |
| Copies of public answers | Memory of the web application | Asked again |

The [design of the product](../design/README.md) changes one line: tickets for the Game Server are signed and not stored anywhere.

A feature that writes to Valkey says in its plan what happens when Valkey is empty. If the answer is that a player loses something or gets
something twice, the data belongs in PostgreSQL.

## Transactions

- An operation that changes more than one row runs in one transaction. A debit and the item it pays for are committed together or not at
  all.
- The operation opens the transaction and passes it to the functions that take part. These never open their own.
- Nothing in a transaction waits for the network, except for the database. Valkey is updated after the commit.
- `READ COMMITTED` is the default. An operation that needs more says why.

## Concurrency

Two requests for the same player arrive at the same time sooner or later. The database decides, not the order of the code:

- Prefer one conditional statement, such as an update that only matches while the balance is sufficient.
- Otherwise lock the row with `select … for update`, and lock several rows always in the same order.
- Constraints back up each rule: a balance has a check, a reward has a unique key.
- Do not read a value, compute in the application and write it back without a lock.

## Idempotency

A request can arrive twice because of a retry, a double click or a game that connects again.

- An operation that moves value takes a key from its caller, and stores it with a unique constraint in the same transaction.
- A repeated key returns the first result. The same key with other content is an error.
- A key in Valkey can only save work. It never decides whether a reward is paid.

## Personal data

- The address, the nickname and the password exist only in `account`, `email_change` and `email_message`, and nowhere under another name. Other modules
  store the identifier of the account.
- A deletion empties the row of the account and keeps its identifier, because the ledger refers to it. A module that stores free text about a player
  removes it in its participant.
- Nothing personal goes into events, logs or reports of errors.
- What has expired is removed every hour. The [table](../../specs/003-player-identity/data-model.md#deletion-and-retention) has the times.

## Ledger

Balances change only through rows that are never updated or deleted. A correction is another row. Amounts are integers in the smallest
unit. The sum of the rows explains each balance.

The [wallet](../../specs/008-wallet/spec.md) keeps one double-entry ledger for beads and stitches, as
[ADR-0032](../../.specify/memory/adr/0032-record-all-value-in-one-double-entry-ledger-with-two.md) proposes:

- `ledger_transaction` has the key, the kind and the cause, `ledger_posting` both sides of each movement. For each currency they add up to 0.
- `wallet` has the two balances of a player. Its row is the lock for everything that concerns the value of this player.
- `post` in `apps/api/src/modules/wallet` is the only way to change a balance. It takes part in the transaction of its caller, so the value and its cause are stored together
  or not at all. The [contract](../../specs/008-wallet/contracts/ledger.md) has its rules and errors.
- The database refuses the rest by itself: a changed or removed transaction, one that is not balanced, a balance below 0.
- Once a day the API compares each balance with its history. [Recovery](../infrastructure/recovery.md#a-balance-differs-from-its-history) says what to do with a difference.

The order of locks, participants and the outbox are in the [design foundations](../design/foundations.md#transactions).

## Paid sessions

A [paid session](../../specs/007-game-sessions/spec.md) is one row of `game_session`, from its charge to its only end. `apps/api/src/modules/game-sessions` owns it:

- The start posts the stake in the transaction that stores the session. A partial unique index allows one open session for each account, and a repeated key finds the first one.
- `game_session_continue` has the bought continues, and `game_session_report` each kind of refused report once, for 90 days.
- A session ends as `settled` or `refunded`. Checks of the table make each end complete, and a trigger refuses to change it afterwards.
- A settlement records the result, pays, returns unused continues and lets its participants grant what belongs to it, in one transaction. A participant that throws undoes all of it, and the
  Game Server repeats its report.
- A session without a sign of life is refunded by the sweeper, which looks every 10 seconds. After an interruption of the platform it waits for 90 seconds, so that the Game Server can repeat its reports.

## Rankings

A [ranking](../../specs/016-leaderboards/plan.md) is a view of data that exists elsewhere, and nothing is paid because of it.

- The ranking of a season is a copy of `season_progress` in Valkey, for every season that is not final: a sorted set, the entry of each player and their number, under
  `rank:season:<season>:<generation>`. One loop in the API applies who changed every half second, always with the present XP.
- Only the process knows which generation is complete. If a part of it is missing, or Valkey does not answer within 200 ms, PostgreSQL answers, and the loop builds another generation. It also
  does so at its start and every hour. `flushall` therefore changes nothing that a visitor sees.
- The best scores of the running season are rows of `game_best_score`, written from `game_session.settled`. They go when their season is final.
- A final season is read from `season_result`.

## Achievements

`achievement_definition` has every accepted achievement, also withdrawn ones. `achievement_progress` has the value of a player for each period, `achievement_mark` the games and days that were
counted already, and `achievement_tier` what was unlocked, with the instant of its cause. Whoever writes them holds the lock of the account, and the primary key of a tier is the last guard against a second
reward. Values and marks leave 62 days after their period, tiers stay as long as the account. The [data model](../../specs/012-achievements/data-model.md) has the details.

## Events between modules

A module that tells others what happened stores an event in `outbox_event` with its change. `outbox_delivery` has a row for each consumer, and one for each account if the
event is about several.

- A delivery and its effect are committed together, so the effect happens once, however often it is tried. Events of an account arrive in their order.
- A failed delivery is repeated with growing pauses, forever. The tenth failure writes a line of the level `error`.
- Events are removed 90 days after their last delivery.

The [contract](../../specs/007-game-sessions/contracts/domain-events.md) has the envelope and every event.

## Migrations

- One file for each change in `packages/database/src/migrations`, in order, listed in `migrate.ts`. A merged migration is never edited.
- The tables of the platform live in the schema `platform`. Run `pnpm db:migrate` and `pnpm db:codegen`, and commit the types.
- While a release is under way, old and new code use the same schema. Removing or renaming takes two releases: first the code stops using
  it, then it goes.
- A migration that removes or renames something has `contracts: true`. An earlier release then refuses to start with this schema, instead of
  failing later.
- Errors are fixed with a new migration. There are no `down` functions, because undoing one on real data is a change of its own.

## Recovery

| Failure | Behaviour |
|---|---|
| PostgreSQL is down | Readiness answers 503. The pool replaces closed connections by itself |
| A connection goes silent | Valkey: replaced after 3 seconds. PostgreSQL: found by TCP keep-alive, and the pool opens others meanwhile |
| Valkey is down | Readiness answers 503. A feature decides whether it can work without a cache |
| Valkey is empty | Nothing is lost. Caches fill again |
| The process stops in a transaction | PostgreSQL rolls it back. The caller repeats the request with the same key |
| A migration fails | It is rolled back, and the older schema stays |

[Backups and recovery](../infrastructure/recovery.md) has the runbook for a lost or damaged database.

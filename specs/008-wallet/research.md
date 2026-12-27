# Research: Wallet

What was checked on 2026-12-27, and what is assumed. The choice of a double-entry ledger is in
[ADR-0032](../../.specify/memory/adr/0032-record-all-value-in-one-double-entry-ledger-with-two.md), which is proposed.

## Lock the wallet row instead of a stricter isolation

- **Decision**: `READ COMMITTED` with `select … for update` on the wallet.
- **Rationale**: every operation of one player already meets at this row. The result is easy to explain, and nothing has to be repeated because of a failed serialization.
- **Alternatives**: `SERIALIZABLE` for all operations, which makes every caller repeat its transaction. One conditional update without a lock, which is not enough, because key, number and balance after it belong together.
- **Checked**: Kysely offers `forUpdate`, `setIsolationLevel` and `setAccessMode`, and its driver for PostgreSQL sends `start transaction isolation level repeatable read read only`.

## A number for each wallet as cursor

- **Decision**: a number without gaps, given under the lock.
- **Rationale**: an instant can repeat within a millisecond, and a transaction that started earlier can commit later.
- **Alternatives**: page numbers, which move with each new transaction. The identifier in version 7, whose order is that of its creation and not of the commit.

## Guarantee of the append-only ledger

- **Decision**: triggers that refuse a change, and missing rights for the role of the API in production.
- **Rationale**: local development and tests use one role that owns the tables. Rights alone would not be tested there, and would not stop the owner.
- **Alternatives**: rights only. A chain of checksums, which proves changes to somebody outside and serves nobody today.
- **Checked**: `infrastructure/stacks/data.yaml` grants `select, insert, update, delete` on all new tables to `knit_api` by default, so the migration has to take rights away.

## Sum of 0 checked at the commit

- **Decision**: a deferred constraint trigger.
- **Rationale**: the postings are separate rows, and a check only sees one row.
- **Alternatives**: an array or a document in one row, which makes sums and indexes harder. The application alone, which the constitution does not forbid, but which loses the second line of defence.

## Large integers

- **Decision**: `bigint` in the database, `number` in the application, converted by the module with a check of the safe range.
- **Rationale**: the driver returns `bigint` as text so that nothing is lost silently. The economy stays far below the limit.
- **Alternatives**: `BigInt` everywhere, which JSON does not know. `integer`, whose limit of 2.1 billion is close enough to need a thought.
- **Assumed**: the behaviour of the driver is that of its documentation. A test of the migration confirms it.

## Properties

- **Decision**: `fast-check` 5 with generated lists of operations, run in groups of 8, against a simple model.
- **Rationale**: [ADR-0036](../../.specify/memory/adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md), proposed. The model only keeps balances and keys.
- **Checked**: version 5.0.1 is current, needs Node.js 22.12 or later and has no peer dependency. A failure prints seed and path, with which it can be repeated.
- **Assumed**: 10 000 operations take less than two minutes in a container. If not, the pull request runs fewer sequences of the same length, and the full number runs at night. That would need a change of SC-001.

## Identifiers

- **Decision**: `randomUUIDv7` of `node:crypto`.
- **Checked**: the function exists in Node.js 26.15, which the repository uses.
